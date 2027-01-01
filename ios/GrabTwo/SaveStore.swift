import Foundation

/// The game saves through the web page's localStorage, which iOS may clear when space runs low.
/// This keeps a copy in the app's own files (included in device backups) and is the one the app trusts.
final class SaveStore {
    private let url: URL
    private(set) var values: [String: String] = [:]
    /// False until the first save exists, so an empty file is never mistaken for "erase everything".
    private(set) var hasFile = false

    init() {
        let dir = URL.applicationSupportDirectory
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        url = dir.appending(path: "save.json")
        if let data = try? Data(contentsOf: url),
           let saved = try? JSONDecoder().decode([String: String].self, from: data) {
            values = saved
            hasFile = true
        }
    }

    func set(_ key: String, to value: String?) {
        guard values[key] != value else { return }
        values[key] = value
        do {
            try JSONEncoder().encode(values).write(to: url, options: .atomic)
            hasFile = true
        } catch {
            NSLog("Grab Two could not write its save: \(error)")
        }
    }

    /// Runs before the game's own code: restores the saved values, then reports every later change.
    var bridgeScript: String {
        let json = (try? JSONEncoder().encode(values)).flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
        return """
        (function () {
          const saved = \(json), hasFile = \(hasFile);
          const post = (key, value) => window.webkit.messageHandlers.save.postMessage({ key, value });
          const set = Storage.prototype.setItem, remove = Storage.prototype.removeItem;
          try {
            if (hasFile) {
              localStorage.clear();
              for (const k in saved) set.call(localStorage, k, saved[k]);
            }
          } catch (e) { /* the game copes without storage */ }
          Storage.prototype.setItem = function (k, v) { post(String(k), String(v)); set.call(this, k, v); };
          Storage.prototype.removeItem = function (k) { post(String(k), null); remove.call(this, k); };
        })();
        """
    }
}
