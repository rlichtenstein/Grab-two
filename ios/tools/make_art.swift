// Draws the app icon and launch image from the game's own art:  swift ios/tools/make_art.swift
import AppKit
import JavaScriptCore

let ios = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
let js = JSContext()!
js.exceptionHandler = { _, e in fatalError("\(e!)") }
for file in ["draw.js", "rooms.js"] {
    let code = try! String(contentsOf: ios.deletingLastPathComponent().appendingPathComponent("public/" + file), encoding: .utf8)
    js.evaluateScript(code.replacingOccurrences(of: "export const", with: "var"))
}
js.evaluateScript("""
function hero() { // the red fighter with a spatula and a pineapple: grab two
  return `<g transform="translate(200 214) scale(3.55) translate(-32 -32)">${shapes(body('r', 'win'))}</g>`
    + at(ROOMS.kitchen.it[1][1], 66, 118, 2.5, -24) + at(ROOMS.kitchen.it[0][1], 336, 112, 2.35, 20);
}
function icon() {
  const rays = [...Array(18)].map((_, i) => { const a = i * 20 * Math.PI / 180, b = a + .17;
    return `M200 220L${200 + 500 * Math.cos(a)} ${220 + 500 * Math.sin(a)}L${200 + 500 * Math.cos(b)} ${220 + 500 * Math.sin(b)}Z` }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 400 400" ${ATT}><rect width="400" height="400" fill="#ff8a1f" stroke="none"/><path d="${rays}" fill="#ffb02e" stroke="none"/>${hero()}</svg>`;
}
function logo() { return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="-10 -10 420 420" ${ATT}>${hero()}</svg>` }
""")

func write(_ svg: String, _ size: Int, opaque: Bool, _ path: String) {
    let image = NSImage(data: js.evaluateScript(svg)!.toString()!.data(using: .utf8)!)!
    let c = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!,
                      bitmapInfo: (opaque ? CGImageAlphaInfo.noneSkipLast : .premultipliedLast).rawValue)!
    NSGraphicsContext.current = NSGraphicsContext(cgContext: c, flipped: false)
    image.draw(in: NSRect(x: 0, y: 0, width: size, height: size))
    let png = NSBitmapImageRep(cgImage: c.makeImage()!).representation(using: .png, properties: [:])!
    try! png.write(to: ios.appendingPathComponent("GrabTwo/Assets.xcassets/" + path))
}
write("icon()", 1024, opaque: true, "AppIcon.appiconset/AppIcon.png")
write("logo()", 600, opaque: false, "LaunchLogo.imageset/LaunchLogo.png")
