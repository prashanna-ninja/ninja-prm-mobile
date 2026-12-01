import Foundation
import Security

/// Values shared with the React Native app. Each one has a twin in
/// src/lib/tasks-widget.ts: change both or the widget silently signs out.
enum Shared {
  static let appGroup = "group.com.adviceninja.ninjaprm"
  /// Team ID + suffix. Listed in app.json and expo-target.config.js entitlements.
  static let keychainGroup = "VRZZL5VA62.com.adviceninja.ninjaprm.shared"
  /// expo-secure-store appends ":no-auth" to `keychainService` when it writes.
  static let keychainService = "ninjaprm.widget:no-auth"
  static let cookieAccount = "cookie"

  static let baseURLKey = "apiBaseUrl"
  static let snapshotKey = "widget.snapshot"
  static let doneKey = "widget.done"

  static let defaultBaseURL = "https://www.ninjaprm.com.au"

  static var defaults: UserDefaults? { UserDefaults(suiteName: appGroup) }

  static var baseURL: String {
    let stored = defaults?.string(forKey: baseURLKey) ?? ""
    let url = stored.isEmpty ? defaultBaseURL : stored
    return url.hasSuffix("/") ? String(url.dropLast()) : url
  }

  /// The Better Auth cookie header the app mirrored for us, or nil when the
  /// user is signed out. Matches expo-secure-store's query shape: service +
  /// account-as-Data + access group.
  static func readCookie() -> String? {
    let query: [String: Any] = [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: keychainService,
      kSecAttrAccount as String: Data(cookieAccount.utf8),
      kSecAttrAccessGroup as String: keychainGroup,
      kSecMatchLimit as String: kSecMatchLimitOne,
      kSecReturnData as String: true,
    ]
    var item: CFTypeRef?
    guard SecItemCopyMatching(query as CFDictionary, &item) == errSecSuccess,
      let data = item as? Data,
      let cookie = String(data: data, encoding: .utf8),
      !cookie.isEmpty
    else { return nil }
    return cookie
  }
}

// MARK: - Model

struct WidgetTask: Codable, Hashable, Identifiable {
  let id: String
  let title: String
  let dueAt: Date?
  let priority: String?
}

/// What the widget last showed. Cached in the App Group so an offline refresh
/// still has something to draw, and so a just-ticked task can stay on screen
/// (struck through) after the server stops returning it.
struct TasksSnapshot: Codable {
  /// Open tasks due today or overdue (the "3 due today" number).
  var dueCount: Int
  /// True when nothing is due and `tasks` are upcoming / undated instead.
  var showingUpcoming: Bool
  var tasks: [WidgetTask]
  var fetchedAt: Date

  static let empty = TasksSnapshot(dueCount: 0, showingUpcoming: false, tasks: [], fetchedAt: .distantPast)

  static func load() -> TasksSnapshot? {
    guard let data = Shared.defaults?.data(forKey: Shared.snapshotKey) else { return nil }
    return try? JSONDecoder().decode(TasksSnapshot.self, from: data)
  }

  func save() {
    if let data = try? JSONEncoder().encode(self) {
      Shared.defaults?.set(data, forKey: Shared.snapshotKey)
    }
  }

  static func clear() {
    Shared.defaults?.removeObject(forKey: Shared.snapshotKey)
    Shared.defaults?.removeObject(forKey: Shared.doneKey)
  }
}

/// Tasks ticked from the widget in the last half hour → shown struck through.
enum DoneStore {
  static let keepFor: TimeInterval = 30 * 60

  /// id → when it was ticked. Expired entries are dropped on read.
  static func recent(now: Date = Date()) -> [String: Date] {
    let raw = Shared.defaults?.dictionary(forKey: Shared.doneKey) as? [String: Double] ?? [:]
    var out: [String: Date] = [:]
    for (id, ts) in raw {
      let at = Date(timeIntervalSince1970: ts)
      if now.timeIntervalSince(at) < keepFor { out[id] = at }
    }
    return out
  }

  static func set(_ id: String, done: Bool) {
    var raw = Shared.defaults?.dictionary(forKey: Shared.doneKey) as? [String: Double] ?? [:]
    if done {
      raw[id] = Date().timeIntervalSince1970
    } else {
      raw.removeValue(forKey: id)
    }
    Shared.defaults?.set(raw, forKey: Shared.doneKey)
  }
}
