import AppIntents
import WidgetKit

/// The circle next to a task in the widget. Ticks it (or unticks a task ticked
/// in the last half hour) on the server, then WidgetKit reloads the timeline.
///
/// Runs in the widget extension, not the app, so it calls the API itself with
/// the mirrored cookie. iOS asks for Face ID first when the phone is locked.
struct ToggleTaskIntent: AppIntent {
  static let title: LocalizedStringResource = "Complete task"
  static let description = IntentDescription("Marks a Ninja PRM task as done.")
  // Only meaningful from the widget; keep it out of Shortcuts and Spotlight.
  static let isDiscoverable: Bool = false

  @Parameter(title: "Task ID")
  var taskId: String

  @Parameter(title: "Done")
  var done: Bool

  init() {}

  init(taskId: String, done: Bool) {
    self.taskId = taskId
    self.done = done
  }

  func perform() async throws -> some IntentResult {
    // Record it first, so the reload that follows draws the strike-through
    // even though the server will no longer list the task as open.
    DoneStore.set(taskId, done: done)
    do {
      try await TasksAPI.setStatus(id: taskId, done: done)
    } catch {
      // Put it back the way it was; the reload shows the server's truth.
      DoneStore.set(taskId, done: !done)
      if let widgetError = error as? WidgetError, case .signedOut = widgetError {
        TasksSnapshot.clear()
      }
    }
    return .result()
  }
}
