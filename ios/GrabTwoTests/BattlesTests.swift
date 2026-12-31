import StoreKit
import StoreKitTest
import WebKit
import XCTest
@testable import GrabTwo

/// Buys from Apple's pretend store (GrabTwo.storekit). No money and no App Store account involved.
@MainActor
final class BattlesTests: XCTestCase {
    private static var session: SKTestSession? // one for all tests: replacing it leaves the store closed for a while
    private var store: SKTestSession { Self.session! }
    private let small = Battles.prefix + "25"

    override func setUp() async throws {
        let first = Self.session == nil
        if first { Self.session = try SKTestSession(configurationFileNamed: "GrabTwo") }
        store.resetToDefaultState()
        store.disableDialogs = true
        store.clearTransactions()
        Battles.erase("test")
        try await wait("pretend store is ready") { (try? await Product.products(for: [self.small]).count) == 1 }
    }

    override func tearDown() async throws { store.clearTransactions() }

    private func wait(_ what: String, _ ok: () async -> Bool) async throws {
        for _ in 0..<40 { if await ok() { return }; try await Task.sleep(for: .milliseconds(250)) }
        struct TimedOut: Error { let waitingFor: String }
        throw TimedOut(waitingFor: what)
    }

    /// A stand-in for the server that counts each receipt once.
    private final class Till {
        var left = 5, seen: Set<UInt64> = [], open = true
        func take(_ receipt: String, _ wallet: String) -> Int? {
            guard open else { return nil }
            var body = String(receipt.split(separator: ".")[1]).replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
            while body.count % 4 != 0 { body += "=" }
            let t = try! JSONSerialization.jsonObject(with: Data(base64Encoded: body)!) as! [String: Any]
            let id = UInt64(t["transactionId"] as! String)!, back = t["revocationDate"] != nil
            if back { if seen.remove(id) != nil { left -= 25 } } else if seen.insert(id).inserted { left += 25 }
            return left
        }
    }

    func testWalletIsKept() {
        let a = Battles(account: "test"), b = Battles(account: "test")
        XCTAssertEqual(a.wallet, b.wallet)
        XCTAssertNotNil(a.wallet.range(of: "^app-[A-Za-z0-9_-]{43}$", options: .regularExpression))
        Battles.erase("test")
        XCTAssertNotEqual(Battles(account: "test").wallet, a.wallet)
    }

    func testBuy() async throws {
        let battles = Battles(account: "test"), till = Till()
        battles.redeem = { till.take($0, $1) }
        var told: [String: Any] = [:]
        battles.onChange = { told.merge($0) { $1 } }
        await battles.loadPacks()
        let packs = try XCTUnwrap(told["packs"] as? [[String: Any]])
        XCTAssertEqual(packs.map { $0["price"] as? String }, ["$1.99", "$6.99"])
        XCTAssertEqual(packs.map { $0["battles"] as? Int }, [25, 100])
        await battles.buy(small)
        XCTAssertEqual(told["left"] as? Int, 30)
        XCTAssertEqual(told["busy"] as? Bool, false)
        await battles.buy(small)
        XCTAssertEqual(told["left"] as? Int, 55, "a pack can be bought again")
        // paid, but the server is out of reach: nothing is lost
        till.open = false
        await battles.buy(small)
        XCTAssertEqual(told["left"] as? Int, 55)
        XCTAssertTrue((told["note"] as? String ?? "").hasPrefix("You've paid"))
        till.open = true
        await battles.catchUp()
        XCTAssertEqual(told["left"] as? Int, 80)
        await battles.catchUp()
        XCTAssertEqual(till.left, 80)
    }

    func testAskToBuyThenRefund() async throws {
        store.askToBuyEnabled = true
        let battles = Battles(account: "test"), till = Till()
        battles.redeem = { till.take($0, $1) }
        var note = ""
        battles.onChange = { if let n = $0["note"] as? String { note = n } }
        battles.start()
        await battles.loadPacks()
        await battles.buy(small)
        XCTAssertEqual(till.left, 5)
        XCTAssertTrue(note.hasPrefix("Waiting for approval"))
        let id = UInt(try XCTUnwrap(store.allTransactions().first).identifier)
        try store.approveAskToBuyTransaction(identifier: id)
        try await wait("approval adds the battles") { till.left == 30 }
        try store.refundTransaction(identifier: UInt(try XCTUnwrap(store.allTransactions().first).identifier))
        try await wait("a refund takes them back") { await battles.checkRefunds(); return till.left == 5 }
    }

    /// The real app against the real server code: permission, the judge, running out, buying more.
    /// Needs tools/dev.mjs running, and TEST_RUNNER_GT_SITE=http://localhost:8734 when starting the tests.
    func testRunningGame() async throws {
        try XCTSkipIf(ProcessInfo.processInfo.environment["GT_SITE"] == nil, "no local server given")
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.first as? UIWindowScene)
        let window = try XCTUnwrap(scene.windows.first { $0.rootViewController is GameViewController })
        Battles.erase("wallet") // a new player
        var web = WKWebView()
        func relaunch() { let game = GameViewController(); window.rootViewController = game; window.layoutIfNeeded(); web = game.webView }
        relaunch()
        func js(_ s: String) async throws -> String { "\(try await web.callAsyncJavaScript("return String(\(s))", contentWorld: .page) ?? "nil")" }
        func tap(_ s: String) async throws { _ = try await js("document.querySelector('\(s)').click()") }
        func shows(_ text: String) async throws {
            try await wait("screen shows: \(text)") { (try? await js("document.getElementById('app').textContent.includes(\"\(text)\")")) == "true" }
        }
        func clean() async throws { for k in ["set", "seen", "game", "net", "ai"] { _ = try await js("localStorage.removeItem('grab-two-1\(k)')") } }
        try await wait("game is ready") { (try? await js("typeof GrabTwoApp.update")) == "function" }
        try await clean() // whatever was played on this simulator before
        relaunch()
        try await wait("game is back") { (try? await js("typeof GrabTwoApp.update + document.querySelectorAll('.splash').length")) == "function1" }
        _ = try await js("(window.sent = [], window.plain = window.fetch, window.fetch = (u, o) => { if (String(u) === '/api/ai') sent.push(JSON.parse(o.body).k); return plain(u, o) })")
        func round() async throws {
            try await tap("[data-a=go]") // open the door
            try await tap(".item"); try await tap(".item:nth-child(2)"); try await tap("#lock")
            try await tap("[data-a=go]") // start the clock
            try await tap(".bar [data-a=end]")
        }
        try await tap("[data-a=enter]")
        try await shows("5 judged battles left")
        try await tap("[data-k=mode][data-v=cpu]")
        try await tap("[data-a=new]")
        try await shows("Can an AI judge read your attacks?")
        let early = try await js("sent.length")
        XCTAssertEqual(early, "0", "nothing is sent before the player says yes")
        try await tap("[data-a=aiyes]")
        for n in 1...5 {
            try await shows("Round \(n) of 5")
            try await round()
            try await shows("squashes")
            try await tap("[data-a=next]")
        }
        try await tap("[data-a=again]")
        try await shows("Round 1 of 5")
        try await round()
        try await shows("out of judged battles")
        try await tap("[data-a=shop]")
        try await shows("25 battles for $1.99")
        try await tap("[data-a=buy]")
        // the shop closes by itself and the judge gets the waiting attacks
        try await shows("squashes")
        // saying no to the AI: everything still works, and nothing is sent
        _ = try await js("(sent.length = 0, localStorage.setItem('grab-two-1ai', '0'))")
        try await tap("[data-a=next]")
        try await round()
        try await shows("You are the judge")
        let quiet = try await js("sent.length")
        XCTAssertEqual(quiet, "0")
        try await tap("[data-a=scored]")
        try await shows("Dead even!")
        _ = try await js("localStorage.setItem('grab-two-1ai', '1')")
        relaunch()
        try await wait("game is back") { (try? await js("document.querySelectorAll('.splash').length")) == "1" }
        try await tap("[data-a=enter]")
        try await shows("24 judged battles left")
        try await clean()
        Battles.erase("wallet")
    }

    /// A finished purchase closes the shop: to the title, or to the fight that ran out. No server needed.
    func testShopCloses() async throws {
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.first as? UIWindowScene)
        let window = try XCTUnwrap(scene.windows.first { $0.rootViewController is GameViewController })
        let game = GameViewController()
        window.rootViewController = game
        window.layoutIfNeeded()
        let web = game.webView!
        func js(_ s: String) async throws -> String { "\(try await web.callAsyncJavaScript("return String(\(s))", contentWorld: .page) ?? "nil")" }
        func shows(_ text: String) async throws {
            try await wait("screen shows: \(text)") { (try? await js("document.getElementById('app').textContent.includes(\"\(text)\")")) == "true" }
        }
        func tap(_ s: String) async throws {
            try await wait("button \(s)") { (try? await js("!!document.querySelector('\(s)')")) == "true" }
            _ = try await js("document.querySelector('\(s)').click()")
        }
        func open(_ left: Int) async throws {
            var stock = left
            game.battles.redeem = { _, _ in stock += 25; return stock }
            web.configuration.userContentController.addUserScript(WKUserScript(source: """
                window.fetch = async (u, o) => { const a = o && o.body ? JSON.parse(o.body) : {};
                  if (a.a === 'open') return new Response('{"on":1,"left":\(left)}');
                  return new Response('{"error":"bad"}', { status: 500 }) };
                for (const k of ['game', 'net']) localStorage.removeItem('grab-two-1' + k);
                localStorage.setItem('grab-two-1ai', '1');
                """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
            _ = try await js("(window.old = 1)")
            web.reload()
            try await wait("a fresh page") { (try? await js("typeof window.old + document.querySelectorAll('.splash').length")) == "undefined1" }
            try await tap("[data-a=enter]")
        }
        try await open(4)
        try await tap("[data-a=shop]")
        try await tap("[data-a=buy]")
        try await shows("25 battles added. Thank you!")
        try await shows("29 judged battles left")
        try await shows("Who are you fighting?")

        try await open(0)
        try await tap("[data-k=mode][data-v=cpu]")
        try await tap("[data-a=new]")
        try await tap("[data-a=go]")
        try await tap(".item"); try await tap(".item:nth-child(2)"); try await tap("#lock")
        try await tap("[data-a=go]")
        try await tap(".bar [data-a=end]")
        try await shows("out of judged battles")
        try await tap("[data-a=shop]")
        try await tap("[data-a=buy]")
        try await shows("The judge didn’t answer") // asked again by itself; there is no judge in this test
        for k in ["game", "ai"] { _ = try await js("localStorage.removeItem('grab-two-1\(k)')") }
    }
}
