import Foundation
import UniformTypeIdentifiers
import WebKit

/// Serves the game to the web view: its files come from inside the app, and anything under /api goes to the game's server.
@MainActor
final class GameFiles: NSObject, WKURLSchemeHandler {
    static let scheme = "grabtwo"
    static let home = URL(string: "grabtwo://game/")!
    #if DEBUG
    /// Set GT_SITE to try the app against tools/dev.mjs.
    static let site = URL(string: ProcessInfo.processInfo.environment["GT_SITE"] ?? "https://grab-two-fight.vercel.app")!
    #else
    static let site = URL(string: "https://grab-two-fight.vercel.app")!
    #endif

    private var calls: [ObjectIdentifier: Task<Void, Never>] = [:]

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return task.didFailWithError(URLError(.badURL)) }
        if url.path.hasPrefix("/api/") { return ask(url, for: task) }
        let name = url.path == "/" || url.path.isEmpty ? "index.html" : url.lastPathComponent
        guard let file = Bundle.main.url(forResource: name, withExtension: nil), let data = try? Data(contentsOf: file) else {
            return answer(task, url, status: 404, type: "text/plain", Data())
        }
        // modules only run when they are served as JavaScript
        let type = file.pathExtension == "js" ? "text/javascript" : UTType(filenameExtension: file.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
        answer(task, url, status: 200, type: type, data)
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {
        calls.removeValue(forKey: ObjectIdentifier(task))?.cancel()
    }

    private func ask(_ url: URL, for task: WKURLSchemeTask) {
        var parts = URLComponents(url: Self.site, resolvingAgainstBaseURL: false)!
        parts.path = url.path
        parts.percentEncodedQuery = url.query(percentEncoded: true)
        var request = URLRequest(url: parts.url!, timeoutInterval: 60)
        request.httpMethod = task.request.httpMethod
        request.httpBody = task.request.httpBody ?? task.request.httpBodyStream.map(Self.drain)
        for name in ["content-type", "x-wallet"] {
            if let value = task.request.value(forHTTPHeaderField: name) { request.setValue(value, forHTTPHeaderField: name) }
        }
        let key = ObjectIdentifier(task)
        calls[key] = Task {
            do {
                let (data, response) = try await URLSession.shared.data(for: request)
                // a task the page has given up on must not be answered: WebKit raises an exception
                guard calls.removeValue(forKey: key) != nil else { return }
                let http = response as? HTTPURLResponse
                answer(task, url, status: http?.statusCode ?? 502, type: http?.mimeType ?? "application/json", data)
            } catch {
                guard calls.removeValue(forKey: key) != nil else { return }
                task.didFailWithError(error)
            }
        }
    }

    private func answer(_ task: WKURLSchemeTask, _ url: URL, status: Int, type: String, _ data: Data) {
        let headers = ["Content-Type": type.hasPrefix("text/") ? type + "; charset=utf-8" : type,
                       "Content-Length": String(data.count), "Cache-Control": "no-store"]
        task.didReceive(HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: headers)!)
        task.didReceive(data)
        task.didFinish()
    }

    private static func drain(_ stream: InputStream) -> Data {
        var data = Data(), buffer = [UInt8](repeating: 0, count: 16384)
        stream.open()
        defer { stream.close() }
        while case let n = stream.read(&buffer, maxLength: buffer.count), n > 0 { data.append(contentsOf: buffer[0..<n]) }
        return data
    }
}
