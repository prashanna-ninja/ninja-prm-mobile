import AppIntents
import SwiftUI
import WidgetKit

// MARK: - Timeline

struct TasksEntry: TimelineEntry {
  enum State {
    case signedOut
    case ready(TasksSnapshot, done: Set<String>)
  }

  let date: Date
  let state: State

  static let sample = TasksEntry(
    date: Date(),
    state: .ready(
      TasksSnapshot(
        dueCount: 3,
        showingUpcoming: false,
        tasks: [
          WidgetTask(id: "1", title: "Call George re: TAG Helpline", dueAt: Date(), priority: "HIGH"),
          WidgetTask(id: "2", title: "Send Sarah the proposal", dueAt: Date(), priority: "NORMAL"),
          WidgetTask(id: "3", title: "Book quarterly review", dueAt: Date(), priority: "NORMAL"),
        ],
        fetchedAt: Date()),
      done: ["2"]))
}

struct TasksProvider: TimelineProvider {
  func placeholder(in context: Context) -> TasksEntry { .sample }

  func getSnapshot(in context: Context, completion: @escaping (TasksEntry) -> Void) {
    if context.isPreview {
      completion(.sample)
      return
    }
    Task { completion(await Self.makeEntry()) }
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<TasksEntry>) -> Void) {
    Task {
      let entry = await Self.makeEntry()
      let now = Date()
      // Every 15 min (iOS treats this as a hint and budgets it), at midnight
      // ("Today" becomes "Overdue"), and when a strike-through expires.
      var next = now.addingTimeInterval(15 * 60)
      let midnight = Calendar.current.startOfDay(for: now.addingTimeInterval(24 * 60 * 60))
      next = min(next, midnight)
      if let oldest = DoneStore.recent(now: now).values.min() {
        next = min(next, oldest.addingTimeInterval(DoneStore.keepFor + 1))
      }
      completion(Timeline(entries: [entry], policy: .after(next)))
    }
  }

  static func makeEntry() async -> TasksEntry {
    let previous = TasksSnapshot.load()
    let done = DoneStore.recent()
    do {
      let fresh = try await TasksAPI.fetchSnapshot()
      let merged = merge(fresh, previous: previous, done: done)
      merged.save()
      return TasksEntry(date: Date(), state: .ready(merged, done: Set(done.keys)))
    } catch WidgetError.signedOut {
      // Never leave the last user's tasks on a lock screen.
      TasksSnapshot.clear()
      return TasksEntry(date: Date(), state: .signedOut)
    } catch {
      // Offline or a server hiccup: keep showing what we had.
      return TasksEntry(date: Date(), state: .ready(previous ?? .empty, done: Set(done.keys)))
    }
  }

  /// The server stops listing a task once it's DONE. Put recently ticked ones
  /// back where they were, so the user sees the strike-through land.
  static func merge(_ fresh: TasksSnapshot, previous: TasksSnapshot?, done: [String: Date]) -> TasksSnapshot {
    guard let previous, !done.isEmpty else { return fresh }
    var tasks = fresh.tasks
    let freshIds = Set(tasks.map(\.id))
    for (index, task) in previous.tasks.enumerated()
    where done[task.id] != nil && !freshIds.contains(task.id) {
      tasks.insert(task, at: min(index, tasks.count))
    }
    var out = fresh
    out.tasks = tasks
    return out
  }
}

// MARK: - Widget

struct TasksWidget: Widget {
  /// Must match TASKS_WIDGET_KIND in src/lib/tasks-widget.ts.
  let kind = "TasksWidget"

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: TasksProvider()) { entry in
      TasksWidgetView(entry: entry)
    }
    .configurationDisplayName("Tasks")
    .description("What's due today. Tap the circle to complete a task.")
    .supportedFamilies([
      .accessoryRectangular,
      .accessoryCircular,
      .accessoryInline,
      .systemSmall,
      .systemMedium,
    ])
  }
}

// MARK: - Views

private let brand = Color(red: 1, green: 137 / 255, blue: 0)

struct TasksWidgetView: View {
  @Environment(\.widgetFamily) private var family
  let entry: TasksEntry

  var body: some View {
    content
      .widgetURL(URL(string: "ninjaprm://tasks"))
      .containerBackground(for: .widget) {
        if isAccessory {
          Color.clear
        } else {
          Rectangle().fill(.background)
        }
      }
  }

  private var isAccessory: Bool {
    family == .accessoryRectangular || family == .accessoryCircular || family == .accessoryInline
  }

  @ViewBuilder
  private var content: some View {
    switch entry.state {
    case .signedOut:
      SignedOutView(family: family)
    case .ready(let snapshot, let done):
      switch family {
      case .accessoryCircular:
        CircularView(snapshot: snapshot)
      case .accessoryInline:
        InlineView(snapshot: snapshot, done: done)
      case .accessoryRectangular:
        ListView(snapshot: snapshot, done: done, rows: 2, compact: true, links: false)
      case .systemSmall:
        ListView(snapshot: snapshot, done: done, rows: 3, compact: false, links: false)
      default:
        ListView(snapshot: snapshot, done: done, rows: 4, compact: false, links: true)
      }
    }
  }
}

private func headerText(_ s: TasksSnapshot) -> String {
  if s.dueCount > 0 { return "\(s.dueCount) due today" }
  return s.tasks.isEmpty ? "All caught up" : "Up next"
}

struct ListView: View {
  let snapshot: TasksSnapshot
  let done: Set<String>
  let rows: Int
  let compact: Bool
  /// Task titles open the task in the app. Only medium widgets allow Link.
  let links: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: compact ? 1 : 6) {
      HStack(spacing: 4) {
        Image(systemName: "checklist")
          .foregroundStyle(compact ? Color.primary : brand)
        Text(headerText(snapshot))
          .lineLimit(1)
      }
      .font(.system(size: compact ? 13 : 14, weight: .semibold))
      .widgetAccentable()

      if snapshot.tasks.isEmpty {
        Text("Nothing open. Nice.")
          .font(.system(size: compact ? 12 : 13))
          .foregroundStyle(.secondary)
      } else {
        ForEach(Array(snapshot.tasks.prefix(rows))) { task in
          TaskRow(task: task, done: done.contains(task.id), compact: compact, link: links)
        }
      }

      if !compact { Spacer(minLength: 0) }
    }
    .frame(maxWidth: .infinity, maxHeight: compact ? nil : .infinity, alignment: .topLeading)
  }
}

struct TaskRow: View {
  let task: WidgetTask
  let done: Bool
  let compact: Bool
  let link: Bool

  var body: some View {
    HStack(spacing: compact ? 4 : 8) {
      Button(intent: ToggleTaskIntent(taskId: task.id, done: !done)) {
        Image(systemName: done ? "checkmark.circle.fill" : "circle")
          .font(.system(size: compact ? 12 : 17, weight: .medium))
          .foregroundStyle(done ? brand : Color.secondary)
          .frame(width: compact ? 14 : 22, height: compact ? 14 : 22)
          .contentShape(Rectangle())
      }
      .buttonStyle(.plain)

      if link, let url = URL(string: "ninjaprm://tasks/\(task.id)") {
        Link(destination: url) { title }
      } else {
        title
      }

      Spacer(minLength: 0)

      if !compact, let due = dueLabel(task.dueAt) {
        Text(due.text)
          .font(.system(size: 11, weight: .medium))
          .foregroundStyle(due.overdue && !done ? Color.red : Color.secondary)
          .lineLimit(1)
      }
    }
  }

  private var title: some View {
    Text(task.title)
      .font(.system(size: compact ? 12 : 14))
      .strikethrough(done)
      .foregroundStyle(done ? Color.secondary : Color.primary)
      .lineLimit(1)
  }
}

struct CircularView: View {
  let snapshot: TasksSnapshot

  var body: some View {
    ZStack {
      AccessoryWidgetBackground()
      VStack(spacing: -2) {
        Text("\(snapshot.dueCount)")
          .font(.system(size: 22, weight: .bold))
        Text("due")
          .font(.system(size: 10, weight: .medium))
      }
    }
    .widgetAccentable()
  }
}

struct InlineView: View {
  let snapshot: TasksSnapshot
  let done: Set<String>

  var body: some View {
    let next = snapshot.tasks.first { !done.contains($0.id) }
    if snapshot.dueCount > 0, let next {
      Label("\(snapshot.dueCount) due · \(next.title)", systemImage: "checklist")
    } else {
      Label("No tasks due", systemImage: "checklist")
    }
  }
}

struct SignedOutView: View {
  let family: WidgetFamily

  var body: some View {
    if family == .accessoryInline {
      Label("Sign in to Ninja PRM", systemImage: "checklist")
    } else if family == .accessoryCircular {
      ZStack {
        AccessoryWidgetBackground()
        Image(systemName: "checklist")
      }
    } else {
      VStack(alignment: .leading, spacing: 2) {
        Text("Ninja PRM").font(.system(size: 13, weight: .semibold)).widgetAccentable()
        Text("Open the app and sign in to see your tasks.")
          .font(.system(size: 12))
          .foregroundStyle(.secondary)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
  }
}

/// "Overdue" / "Today" / "Tomorrow" / "Thu 4 Dec". `dueAt` is the start of the
/// due day in the user's timezone, so comparing calendar days is enough.
private func dueLabel(_ date: Date?) -> (text: String, overdue: Bool)? {
  guard let date else { return nil }
  let cal = Calendar.current
  let today = cal.startOfDay(for: Date())
  let day = cal.startOfDay(for: date)
  if day < today { return ("Overdue", true) }
  if day == today { return ("Today", false) }
  if cal.isDateInTomorrow(date) { return ("Tomorrow", false) }
  let f = DateFormatter()
  f.setLocalizedDateFormatFromTemplate("EEE d MMM")
  return (f.string(from: date), false)
}
