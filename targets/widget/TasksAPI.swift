import Foundation

enum WidgetError: Error {
  case signedOut
  case http(Int)
}

/// The two task calls the widget makes, straight to the PRM API with the
/// mirrored session cookie: the same endpoints and headers as the app's
/// apiFetch (src/lib/api-client.ts).
enum TasksAPI {
  private struct ListResponse: Decodable {
    let tasks: [WidgetTask]
    let totalCount: Int
  }

  /// Due today + overdue first. If there are none, the next upcoming and
  /// undated open tasks, so the widget never sits empty while work exists.
  static func fetchSnapshot(limit: Int = 6) async throws -> TasksSnapshot {
    let startOfTomorrow = Calendar.current.startOfDay(
      for: Date().addingTimeInterval(24 * 60 * 60))
    let due = try await list([
      "status": "OPEN",
      "sortBy": "dueAt",
      "sortOrder": "asc",
      "pageSize": String(limit),
      "dueBefore": isoString(startOfTomorrow),
    ])
    if !due.tasks.isEmpty {
      return TasksSnapshot(dueCount: due.totalCount, showingUpcoming: false, tasks: due.tasks, fetchedAt: Date())
    }
    // Postgres sorts NULL last on ASC: dated upcoming first, then undated.
    let upcoming = try await list([
      "status": "OPEN",
      "sortBy": "dueAt",
      "sortOrder": "asc",
      "pageSize": String(limit),
    ])
    return TasksSnapshot(dueCount: 0, showingUpcoming: true, tasks: upcoming.tasks, fetchedAt: Date())
  }

  /// PATCH status only, never contactIds (see useSetTaskStatus in tasks.api.ts).
  static func setStatus(id: String, done: Bool) async throws {
    let body = try JSONSerialization.data(withJSONObject: ["status": done ? "DONE" : "OPEN"])
    _ = try await request(path: "/api/v1/tasks/\(id)", method: "PATCH", body: body)
  }

  // MARK: - Plumbing

  private static func list(_ params: [String: String]) async throws -> ListResponse {
    var comps = URLComponents()
    comps.queryItems = params.sorted { $0.key < $1.key }.map { URLQueryItem(name: $0.key, value: $0.value) }
    let query = comps.percentEncodedQuery ?? ""
    let data = try await request(path: "/api/v1/tasks?\(query)")
    return try decoder().decode(ListResponse.self, from: data)
  }

  private static func request(path: String, method: String = "GET", body: Data? = nil) async throws -> Data {
    guard let cookie = Shared.readCookie() else { throw WidgetError.signedOut }
    guard let url = URL(string: Shared.baseURL + path) else { throw WidgetError.http(0) }

    var req = URLRequest(url: url)
    req.httpMethod = method
    req.httpBody = body
    req.timeoutInterval = 15
    req.setValue("application/json", forHTTPHeaderField: "Accept")
    req.setValue("application/json", forHTTPHeaderField: "Content-Type")
    req.setValue(cookie, forHTTPHeaderField: "Cookie")
    // Same trap as the app's `credentials: "omit"`: URLSession must not add
    // its own cookie jar copy on top of our header.
    req.httpShouldHandleCookies = false

    let config = URLSessionConfiguration.ephemeral
    config.httpCookieStorage = nil
    config.httpShouldSetCookies = false
    let session = URLSession(configuration: config)
    defer { session.finishTasksAndInvalidate() }

    let (data, response) = try await session.data(for: req)
    let status = (response as? HTTPURLResponse)?.statusCode ?? 0
    if status == 401 { throw WidgetError.signedOut }
    guard (200..<300).contains(status) else { throw WidgetError.http(status) }
    return data
  }

  private static func isoString(_ date: Date) -> String {
    let f = ISO8601DateFormatter()
    f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return f.string(from: date)
  }

  /// The API sends `2026-12-01T13:00:00.000Z`; accept with or without millis.
  private static func decoder() -> JSONDecoder {
    let d = JSONDecoder()
    d.dateDecodingStrategy = .custom { decoder in
      let container = try decoder.singleValueContainer()
      let raw = try container.decode(String.self)
      let withMillis = ISO8601DateFormatter()
      withMillis.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
      if let date = withMillis.date(from: raw) ?? ISO8601DateFormatter().date(from: raw) {
        return date
      }
      throw DecodingError.dataCorruptedError(in: container, debugDescription: "Bad date: \(raw)")
    }
    return d
  }
}
