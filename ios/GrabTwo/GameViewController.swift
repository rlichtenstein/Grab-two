import UIKit
import WebKit

/// Shows the game full screen. The game is inside the app; only the judge, the painter and two-device rooms use the network.
final class GameViewController: UIViewController, WKNavigationDelegate, WKScriptMessageHandler {
    private let saves = SaveStore()
    let battles = Battles()
    private(set) var webView: WKWebView!

    override var preferredStatusBarStyle: UIStatusBarStyle { .darkContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        let cover = UIColor(named: "LaunchBackground")
        view.backgroundColor = cover

        let config = WKWebViewConfiguration()
        config.mediaTypesRequiringUserActionForPlayback = []
        config.allowsInlineMediaPlayback = true
        config.setURLSchemeHandler(GameFiles(), forURLScheme: GameFiles.scheme)
        config.userContentController.add(self, name: "save")
        config.userContentController.add(self, name: "app")

        webView = WKWebView(frame: view.bounds, configuration: config)
        webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        webView.navigationDelegate = self
        webView.isOpaque = false
        webView.backgroundColor = cover
        webView.allowsLinkPreview = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never // the page leaves room for the notch itself
        webView.scrollView.showsVerticalScrollIndicator = false
        #if DEBUG
        webView.isInspectable = true
        #endif
        view.addSubview(webView)
        loadGame()

        battles.onChange = { [weak self] in self?.tellGame($0) }
        #if DEBUG
        // the tests open a pretend store first, and an app that already asked the real one keeps using it
        if ProcessInfo.processInfo.environment["XCTestConfigurationFilePath"] != nil { return }
        #endif
        battles.start()
    }

    /// What the game sees as window.GrabTwoApp. On the web it does not exist, and there is no shop.
    private var appScript: String {
        """
        (function () {
          const post = (type, data) => window.webkit.messageHandlers.app.postMessage({ type, data: data === undefined ? null : data });
          window.GrabTwoApp = { site: '\(GameFiles.site.absoluteString)', wallet: '\(battles.wallet)', post };
          // the iPhone's own share sheet
          const read = f => new Promise((yes, no) => { const r = new FileReader(); r.onload = () => yes({ name: f.name, data: r.result.split(',')[1] }); r.onerror = no; r.readAsDataURL(f); });
          const give = (name, value) => Object.defineProperty(navigator, name, { value, configurable: true });
          give('canShare', () => true);
          give('share', async d => post('share', { text: d.text || null, url: d.url || null, files: await Promise.all([...(d.files || [])].map(read)) }));
          // the keyboard's microphone does this job without asking for any permission
          for (const k of ['SpeechRecognition', 'webkitSpeechRecognition']) try { Object.defineProperty(window, k, { value: undefined, configurable: true }); } catch (e) {}
        })();
        """
    }

    private func tellGame(_ change: [String: Any]) {
        webView.callAsyncJavaScript("if (window.GrabTwoApp) (GrabTwoApp.update || (c => Object.assign(GrabTwoApp, c)))(change);",
                                    arguments: ["change": change], in: nil, in: .page)
    }

    private func loadGame() {
        let scripts = webView.configuration.userContentController
        scripts.removeAllUserScripts()
        for source in [saves.bridgeScript, appScript] {
            scripts.addUserScript(WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        webView.load(URLRequest(url: GameFiles.home))
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any] else { return }
        if message.name == "save", let key = body["key"] as? String {
            saves.set(key, to: body["value"] as? String)
            return
        }
        switch body["type"] as? String {
        case "packs": Task { await battles.loadPacks() }
        case "buy": if let id = body["data"] as? String { Task { await battles.buy(id) } }
        case "share": if let data = body["data"] as? [String: Any] { share(data) }
        case "page":
            if let page = body["data"] as? String, ["privacy", "support"].contains(page) {
                UIApplication.shared.open(GameFiles.site.appending(path: page + ".html"))
            }
        default: break
        }
    }

    private func share(_ data: [String: Any]) {
        var things: [Any] = []
        if let text = data["text"] as? String { things.append(text) }
        if let url = (data["url"] as? String).flatMap(URL.init(string:)) { things.append(url) }
        for file in data["files"] as? [[String: String]] ?? [] {
            guard let name = file["name"], let bytes = file["data"].flatMap({ Data(base64Encoded: $0) }) else { continue }
            let url = FileManager.default.temporaryDirectory.appending(path: (name as NSString).lastPathComponent)
            if (try? bytes.write(to: url, options: .atomic)) != nil { things.append(url) }
        }
        guard !things.isEmpty, presentedViewController == nil else { return }
        let sheet = UIActivityViewController(activityItems: things, applicationActivities: nil)
        sheet.popoverPresentationController?.sourceView = view
        sheet.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.maxY - 80, width: 0, height: 0)
        present(sheet, animated: true)
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        action.request.url?.scheme == GameFiles.scheme ? .allow : .cancel
    }

    // iOS can shut down the page while the app is in the background: start again from the last save.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        loadGame()
    }
}
