import AppKit
import Foundation

let width = 630
let height = 500

guard let rep = NSBitmapImageRep(
    bitmapDataPlanes: nil,
    pixelsWide: width,
    pixelsHigh: height,
    bitsPerSample: 8,
    samplesPerPixel: 4,
    hasAlpha: true,
    isPlanar: false,
    colorSpaceName: .deviceRGB,
    bytesPerRow: width * 4,
    bitsPerPixel: 32
) else {
    fatalError("Failed to allocate bitmap")
}

NSGraphicsContext.saveGraphicsState()
let ctx = NSGraphicsContext(bitmapImageRep: rep)!
NSGraphicsContext.current = ctx
let cgContext = ctx.cgContext

// 1. Deep Space Gradient Background
let colorSpace = CGColorSpaceCreateDeviceRGB()
let bgColors = [
    NSColor(red: 5/255.0, green: 8/255.0, blue: 17/255.0, alpha: 1.0).cgColor,
    NSColor(red: 10/255.0, green: 17/255.0, blue: 34/255.0, alpha: 1.0).cgColor,
    NSColor(red: 4/255.0, green: 6/255.0, blue: 12/255.0, alpha: 1.0).cgColor
] as CFArray
let bgLocations: [CGFloat] = [0.0, 0.55, 1.0]
if let bgGradient = CGGradient(colorsSpace: colorSpace, colors: bgColors, locations: bgLocations) {
    cgContext.drawLinearGradient(bgGradient, start: CGPoint(x: 0, y: 0), end: CGPoint(x: width, y: height), options: [])
}

// 2. Gravitational Grid Lines (Faint Cyber-Grid)
cgContext.saveGState()
cgContext.setStrokeColor(NSColor(red: 30/255.0, green: 41/255.0, blue: 59/255.0, alpha: 0.35).cgColor)
cgContext.setLineWidth(1.0)
let gridSpacing: CGFloat = 35.0
var x: CGFloat = 0.0
while x <= CGFloat(width) {
    cgContext.move(to: CGPoint(x: x, y: 0))
    cgContext.addLine(to: CGPoint(x: x, y: CGFloat(height)))
    x += gridSpacing
}
var y: CGFloat = 0.0
while y <= CGFloat(height) {
    cgContext.move(to: CGPoint(x: 0, y: y))
    cgContext.addLine(to: CGPoint(x: CGFloat(width), y: y))
    y += gridSpacing
}
cgContext.strokePath()
cgContext.restoreGState()

// 3. Central Gravity Well & Glowing Atmospheres
// Planet Center Coordinates (flipped Cocoa coords: height - Y)
let planetX: CGFloat = 430.0
let planetY: CGFloat = 260.0 // from bottom

// Radial glow for gravity well
cgContext.saveGState()
let glowColors = [
    NSColor(red: 56/255.0, green: 189/255.0, blue: 248/255.0, alpha: 0.35).cgColor,
    NSColor(red: 14/255.0, green: 165/255.0, blue: 233/255.0, alpha: 0.15).cgColor,
    NSColor(red: 2/255.0, green: 132/255.0, blue: 199/255.0, alpha: 0.0).cgColor
] as CFArray
let glowLocations: [CGFloat] = [0.0, 0.5, 1.0]
if let glowGrad = CGGradient(colorsSpace: colorSpace, colors: glowColors, locations: glowLocations) {
    cgContext.drawRadialGradient(glowGrad, startCenter: CGPoint(x: planetX, y: planetY), startRadius: 10, endCenter: CGPoint(x: planetX, y: planetY), endRadius: 180, options: [])
}
cgContext.restoreGState()

// Gravity field concentric distortion rings
cgContext.saveGState()
for r in [65.0, 105.0, 145.0] {
    let alpha = CGFloat(0.4 - (r - 65.0) * 0.002)
    cgContext.setStrokeColor(NSColor(red: 56/255.0, green: 189/255.0, blue: 248/255.0, alpha: alpha).cgColor)
    cgContext.setLineWidth(1.0)
    cgContext.setLineDash(phase: 0, lengths: [4, 6])
    cgContext.strokeEllipse(in: CGRect(x: planetX - r, y: planetY - r, width: r * 2, height: r * 2))
}
cgContext.restoreGState()

// Main Planet Sphere
cgContext.saveGState()
let planetR: CGFloat = 38.0
let planetColors = [
    NSColor(red: 56/255.0, green: 189/255.0, blue: 248/255.0, alpha: 1.0).cgColor,
    NSColor(red: 14/255.0, green: 116/255.0, blue: 144/255.0, alpha: 1.0).cgColor,
    NSColor(red: 8/255.0, green: 47/255.0, blue: 73/255.0, alpha: 1.0).cgColor
] as CFArray
if let planetGrad = CGGradient(colorsSpace: colorSpace, colors: planetColors, locations: [0.0, 0.6, 1.0]) {
    cgContext.addEllipse(in: CGRect(x: planetX - planetR, y: planetY - planetR, width: planetR * 2, height: planetR * 2))
    cgContext.clip()
    cgContext.drawRadialGradient(planetGrad, startCenter: CGPoint(x: planetX - 12, y: planetY + 12), startRadius: 0, endCenter: CGPoint(x: planetX, y: planetY), endRadius: planetR, options: [])
}
cgContext.restoreGState()

// Secondary Moon / Small Planet
let moonX: CGFloat = 530.0
let moonY: CGFloat = 130.0
let moonR: CGFloat = 18.0
cgContext.saveGState()
let moonColors = [
    NSColor(red: 244/255.0, green: 114/255.0, blue: 182/255.0, alpha: 1.0).cgColor,
    NSColor(red: 131/255.0, green: 24/255.0, blue: 67/255.0, alpha: 1.0).cgColor
] as CFArray
if let moonGrad = CGGradient(colorsSpace: colorSpace, colors: moonColors, locations: [0.0, 1.0]) {
    cgContext.addEllipse(in: CGRect(x: moonX - moonR, y: moonY - moonR, width: moonR * 2, height: moonR * 2))
    cgContext.clip()
    cgContext.drawRadialGradient(moonGrad, startCenter: CGPoint(x: moonX - 5, y: moonY + 5), startRadius: 0, endCenter: CGPoint(x: moonX, y: moonY), endRadius: moonR, options: [])
}
cgContext.restoreGState()

// 4. Goal Portal Beacon (Emerald Pulse Ring)
let portalX: CGFloat = 535.0
let portalY: CGFloat = 390.0
let portalR: CGFloat = 28.0

// Portal Glow
cgContext.saveGState()
let portalGlow = [
    NSColor(red: 16/255.0, green: 185/255.0, blue: 129/255.0, alpha: 0.5).cgColor,
    NSColor(red: 5/255.0, green: 150/255.0, blue: 105/255.0, alpha: 0.0).cgColor
] as CFArray
if let pGrad = CGGradient(colorsSpace: colorSpace, colors: portalGlow, locations: [0.0, 1.0]) {
    cgContext.drawRadialGradient(pGrad, startCenter: CGPoint(x: portalX, y: portalY), startRadius: 5, endCenter: CGPoint(x: portalX, y: portalY), endRadius: 70, options: [])
}
cgContext.restoreGState()

// Outer portal dashed spin ring
cgContext.saveGState()
cgContext.setStrokeColor(NSColor(red: 52/255.0, green: 211/255.0, blue: 153/255.0, alpha: 0.9).cgColor)
cgContext.setLineWidth(2.5)
cgContext.setLineDash(phase: 0, lengths: [6, 4])
cgContext.strokeEllipse(in: CGRect(x: portalX - portalR, y: portalY - portalR, width: portalR * 2, height: portalR * 2))
// Inner portal core
cgContext.setFillColor(NSColor(red: 16/255.0, green: 185/255.0, blue: 129/255.0, alpha: 0.85).cgColor)
cgContext.fillEllipse(in: CGRect(x: portalX - 9, y: portalY - 9, width: 18, height: 18))
// Center white beacon
cgContext.setFillColor(NSColor.white.cgColor)
cgContext.fillEllipse(in: CGRect(x: portalX - 4, y: portalY - 4, width: 8, height: 8))
cgContext.restoreGState()

// 5. Curved Slingshot Trajectory Arc (Bending Around Planet into Portal)
cgContext.saveGState()
cgContext.setStrokeColor(NSColor(red: 56/255.0, green: 189/255.0, blue: 248/255.0, alpha: 0.95).cgColor)
cgContext.setLineWidth(3.0)
cgContext.setLineDash(phase: 0, lengths: [6, 4])

let trajectory = CGMutablePath()
trajectory.move(to: CGPoint(x: 230, y: 110))
trajectory.addCurve(to: CGPoint(x: portalX, y: portalY), control1: CGPoint(x: 320, y: 150), control2: CGPoint(x: 380, y: 390))
cgContext.addPath(trajectory)
cgContext.strokePath()
cgContext.restoreGState()

// Trajectory particles & dots
let dotPoints: [CGPoint] = [
    CGPoint(x: 250, y: 122),
    CGPoint(x: 285, y: 145),
    CGPoint(x: 330, y: 195),
    CGPoint(x: 370, y: 270),
    CGPoint(x: 415, y: 340),
    CGPoint(x: 470, y: 375),
    CGPoint(x: 510, y: 387)
]
cgContext.saveGState()
for pt in dotPoints {
    cgContext.setFillColor(NSColor(red: 125/255.0, green: 211/255.0, blue: 252/255.0, alpha: 0.9).cgColor)
    cgContext.fillEllipse(in: CGRect(x: pt.x - 3, y: pt.y - 3, width: 6, height: 6))
}
cgContext.restoreGState()

// Launch Probe Vessel (Triangle with glow)
cgContext.saveGState()
let probeX: CGFloat = 230.0
let probeY: CGFloat = 110.0
let probePath = CGMutablePath()
probePath.move(to: CGPoint(x: probeX + 14, y: probeY + 8))
probePath.addLine(to: CGPoint(x: probeX - 8, y: probeY + 16))
probePath.addLine(to: CGPoint(x: probeX - 2, y: probeY + 8))
probePath.addLine(to: CGPoint(x: probeX - 8, y: probeY))
probePath.closeSubpath()
cgContext.setFillColor(NSColor.white.cgColor)
cgContext.addPath(probePath)
cgContext.fillPath()
cgContext.restoreGState()

// 6. Typography & UI Branding

// Top Left Category Tag
let catFont = NSFont.monospacedSystemFont(ofSize: 11, weight: .bold)
let catAttr: [NSAttributedString.Key: Any] = [
    .font: catFont,
    .foregroundColor: NSColor(red: 56/255.0, green: 189/255.0, blue: 248/255.0, alpha: 1.0),
    .kern: 1.8
]
"// 2D KEPLERIAN GRAVITY SLINGSHOT".draw(at: NSPoint(x: 40, y: height - 55), withAttributes: catAttr)

// Top Right Brand Tag
let brandFont = NSFont.monospacedSystemFont(ofSize: 11, weight: .bold)
let brandAttr: [NSAttributedString.Key: Any] = [
    .font: brandFont,
    .foregroundColor: NSColor(red: 148/255.0, green: 163/255.0, blue: 184/255.0, alpha: 0.9),
    .kern: 1.5
]
"MINTY.RED ARCADE".draw(at: NSPoint(x: width - 170, y: height - 55), withAttributes: brandAttr)

// Main Title: ORBITDROP
let titleFont = NSFont.systemFont(ofSize: 58, weight: .black)
let titleAttr: [NSAttributedString.Key: Any] = [
    .font: titleFont,
    .foregroundColor: NSColor.white,
    .kern: -1.0
]
"ORBITDROP".draw(at: NSPoint(x: 38, y: height - 130), withAttributes: titleAttr)

// Subtitle Tagline
let subFont = NSFont.systemFont(ofSize: 14, weight: .bold)
let subAttr: [NSAttributedString.Key: Any] = [
    .font: subFont,
    .foregroundColor: NSColor(red: 203/255.0, green: 213/255.0, blue: 225/255.0, alpha: 0.95),
    .kern: 1.2
]
"MICRO-GRAVITY ORBITAL MECHANICS".draw(at: NSPoint(x: 40, y: height - 158), withAttributes: subAttr)

// Hook description line
let descFont = NSFont.systemFont(ofSize: 12.5, weight: .medium)
let descAttr: [NSAttributedString.Key: Any] = [
    .font: descFont,
    .foregroundColor: NSColor(red: 148/255.0, green: 163/255.0, blue: 184/255.0, alpha: 0.95)
]
"Slingshot probes around multi-body gravity wells into the portal.".draw(at: NSPoint(x: 40, y: height - 188), withAttributes: descAttr)

// Bottom Feature Badges / Pills
func drawBadge(text: String, x: CGFloat, y: CGFloat, color: NSColor, bg: NSColor, border: NSColor) -> CGFloat {
    let bFont = NSFont.monospacedSystemFont(ofSize: 9.5, weight: .bold)
    let bAttr: [NSAttributedString.Key: Any] = [
        .font: bFont,
        .foregroundColor: color,
        .kern: 0.8
    ]
    let str = NSAttributedString(string: text, attributes: bAttr)
    let sz = str.size()
    let padX: CGFloat = 10.0
    let padY: CGFloat = 5.0
    let pillRect = NSRect(x: x, y: y, width: sz.width + padX * 2, height: sz.height + padY * 2)
    
    let path = NSBezierPath(roundedRect: pillRect, xRadius: 6, yRadius: 6)
    bg.setFill()
    path.fill()
    border.setStroke()
    path.lineWidth = 1
    path.stroke()
    
    str.draw(at: NSPoint(x: x + padX, y: y + padY - 0.5))
    return pillRect.width
}

let badgeY: CGFloat = 36.0
var curX: CGFloat = 40.0

let cyan = NSColor(red: 56/255.0, green: 189/255.0, blue: 248/255.0, alpha: 1.0)
let cyanBg = NSColor(red: 14/255.0, green: 165/255.0, blue: 233/255.0, alpha: 0.15)
let cyanBorder = NSColor(red: 56/255.0, green: 189/255.0, blue: 248/255.0, alpha: 0.4)
curX += drawBadge(text: "5 DAILY MISSIONS", x: curX, y: badgeY, color: cyan, bg: cyanBg, border: cyanBorder) + 10.0

let emerald = NSColor(red: 52/255.0, green: 211/255.0, blue: 153/255.0, alpha: 1.0)
let emBg = NSColor(red: 16/255.0, green: 185/255.0, blue: 129/255.0, alpha: 0.15)
let emBorder = NSColor(red: 52/255.0, green: 211/255.0, blue: 153/255.0, alpha: 0.4)
curX += drawBadge(text: "BROWSER READY // ZERO INSTALLS", x: curX, y: badgeY, color: emerald, bg: emBg, border: emBorder) + 10.0

let amber = NSColor(red: 251/255.0, green: 191/255.0, blue: 36/255.0, alpha: 1.0)
let amberBg = NSColor(red: 245/255.0, green: 158/255.0, blue: 11/255.0, alpha: 0.15)
let amberBorder = NSColor(red: 251/255.0, green: 191/255.0, blue: 36/255.0, alpha: 0.4)
_ = drawBadge(text: "PHYSICS PUZZLE", x: curX, y: badgeY, color: amber, bg: amberBg, border: amberBorder)

// Outer Border Frame
let outerBorder = NSColor(red: 56/255.0, green: 189/255.0, blue: 248/255.0, alpha: 0.25)
let outerPath = NSBezierPath(rect: NSRect(x: 0.5, y: 0.5, width: CGFloat(width) - 1.0, height: CGFloat(height) - 1.0))
outerBorder.setStroke()
outerPath.lineWidth = 1.0
outerPath.stroke()

NSGraphicsContext.restoreGraphicsState()

if let pngData = rep.representation(using: .png, properties: [:]) {
    let outUrl = URL(fileURLWithPath: "orbitdrop-itch-cover-630x500.png")
    try? pngData.write(to: outUrl)
    print("SUCCESS: 630x500 image created at \(outUrl.path) (\(pngData.count) bytes)")
} else {
    print("ERROR: Failed to encode PNG")
}
