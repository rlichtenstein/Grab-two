import Security
import StoreKit

/// Battle packs from the App Store. The game's server counts the battles (lib/purse.js); this buys them and hands Apple's signed receipt to the server.
@MainActor
final class Battles {
    static let prefix = "com.rlichtenstein.grabtwo.battles"
    static let packs = [25, 100] // product IDs are the prefix plus the number
    static func size(_ productID: String) -> Int? { packs.first { prefix + String($0) == productID } }

    /// The secret this iPhone's battles belong to. Kept in the keychain, so deleting the app neither loses paid battles nor brings back the free ones.
    let wallet: String
    private var products: [Product] = []
    private var updates: Task<Void, Never>?
    private var toldRefunds: Set<UInt64> = []
    /// Tells the game what changed: left, packs, busy, note.
    var onChange: ([String: Any]) -> Void = { _ in }
    /// Gives the server a receipt and returns how many battles are left, or nil if it could not be counted now.
    var redeem: (_ receipt: String, _ wallet: String) async -> Int? = Battles.askServer

    init(account: String = "wallet") {
        if let kept = Self.read(account) {
            wallet = kept
        } else {
            let secret = Data((0..<32).map { _ in UInt8.random(in: .min ... .max) }).base64EncodedString()
                .replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
            wallet = "app-" + secret
            Self.write(wallet, account)
        }
    }

    func start() {
        // purchases approved later (Ask to Buy). Listen before anything else, or one that arrives meanwhile is missed.
        updates = Task { [weak self] in
            for await result in Transaction.updates { await self?.settle(result) }
        }
        Task { [weak self] in await self?.catchUp() }
    }

    /// The app is on screen again.
    func resume() async { if updates != nil { await catchUp() } }

    /// Packs that were paid for but never reached the server, and refunds.
    func catchUp() async {
        for await result in Transaction.unfinished { await settle(result) }
        await checkRefunds()
    }

    /// Nobody is told about a refunded pack, so look through past purchases. Needs SKIncludeConsumableInAppPurchaseHistory in Info.plist, and iOS 18.
    func checkRefunds() async {
        for await result in Transaction.all {
            if case .verified(let transaction) = result, transaction.revocationDate != nil, !toldRefunds.contains(transaction.id) { await settle(result) }
        }
    }

    @discardableResult
    private func settle(_ result: VerificationResult<Transaction>) async -> Bool {
        guard case .verified(let transaction) = result, Self.size(transaction.productID) != nil else { return false }
        // finish only once the server has counted it; otherwise the App Store offers the purchase again
        guard let left = await redeem(result.jwsRepresentation, wallet) else { return false }
        if transaction.revocationDate != nil { toldRefunds.insert(transaction.id) }
        onChange(["left": left, "note": ""])
        await transaction.finish()
        return true
    }

    private static func askServer(_ receipt: String, _ wallet: String) async -> Int? {
        var request = URLRequest(url: GameFiles.site.appending(path: "api/shop"), timeoutInterval: 30)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "content-type")
        request.setValue(wallet, forHTTPHeaderField: "x-wallet")
        request.httpBody = try? JSONEncoder().encode(["a": "apple", "receipt": receipt])
        guard let (data, response) = try? await URLSession.shared.data(for: request), (response as? HTTPURLResponse)?.statusCode == 200 else { return nil }
        return (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["left"] as? Int
    }

    func loadPacks() async {
        if products.isEmpty {
            products = ((try? await Product.products(for: Self.packs.map { Self.prefix + String($0) })) ?? []).sorted { $0.price < $1.price }
        }
        if products.isEmpty { return onChange(["note": "The App Store can't be reached right now. Check your connection and try again."]) }
        onChange(["packs": products.map { ["id": $0.id, "battles": Self.size($0.id) ?? 0, "price": $0.displayPrice] }])
    }

    func buy(_ id: String) async {
        guard let product = products.first(where: { $0.id == id }) else { return }
        onChange(["busy": true, "note": ""])
        defer { onChange(["busy": false]) }
        do {
            switch try await product.purchase() {
            case .success(let result):
                guard case .verified = result else {
                    onChange(["note": "The App Store couldn't confirm that purchase, so no battles were added."])
                    return
                }
                if await !settle(result) { onChange(["note": "You've paid, but the game's server didn't answer. Your battles will be added next time you open the game with a connection."]) }
            case .pending:
                onChange(["note": "Waiting for approval. Your battles arrive as soon as it comes through."])
            case .userCancelled:
                break
            @unknown default:
                break
            }
        } catch {
            onChange(["note": "That didn't go through, and no battles were added. Try again in a moment."])
        }
    }

    // MARK: keychain

    private static func query(_ account: String) -> [CFString: Any] {
        [kSecClass: kSecClassGenericPassword, kSecAttrService: "com.rlichtenstein.grabtwo", kSecAttrAccount: account]
    }

    private static func read(_ account: String) -> String? {
        var found: CFTypeRef?
        let q = query(account).merging([kSecReturnData: true]) { $1 }
        guard SecItemCopyMatching(q as CFDictionary, &found) == errSecSuccess, let data = found as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    private static func write(_ secret: String, _ account: String) {
        // stays on this iPhone: a copy in a backup would let two phones spend the same battles
        let new = query(account).merging([kSecValueData: Data(secret.utf8), kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]) { $1 }
        let status = SecItemAdd(new as CFDictionary, nil)
        if status != errSecSuccess { NSLog("Grab Two could not store its wallet: \(status)") }
    }

    #if DEBUG
    static func erase(_ account: String) { SecItemDelete(query(account) as CFDictionary) }
    #endif
}
