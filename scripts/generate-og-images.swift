import AppKit
import Foundation

struct OGCard {
    let slug: String
    let url: String
    let topRightGrey: String
    let topRightAccent: String
    let category: String
    let headline: String
    let colorR: Double
    let colorG: Double
    let colorB: Double
    let description: String
}

let cards: [OGCard] = [
    OGCard(
        slug: "orbitdrop",
        url: "MINTY.RED/ORBITDROP",
        topRightGrey: "5 MISSIONS",
        topRightAccent: "DAILY EXPEDITION",
        category: "// GRAVITY PUZZLE",
        headline: "ORBITDROP",
        colorR: 56/255.0, colorG: 189/255.0, colorB: 248/255.0, // #38bdf8
        description: "Slingshot your space probes around the gravity of planets and steer them into the goal portal."
    ),
    OGCard(
        slug: "ethnos",
        url: "MINTY.RED/ETHNOS",
        topRightGrey: "5 ROUNDS",
        topRightAccent: "DAILY CHALLENGE",
        category: "// WORLD FACES & GEOGRAPHY",
        headline: "ETHNOS",
        colorR: 6/255.0, colorG: 182/255.0, colorB: 212/255.0, // #06b6d4
        description: "Look at real composite portraits of people from across the globe and pinpoint their home regions on the world map."
    ),
    OGCard(
        slug: "bearings",
        url: "MINTY.RED/BEARINGS",
        topRightGrey: "5 ARCS",
        topRightAccent: "DAILY COMPASS",
        category: "// GLOBAL NAVIGATION",
        headline: "BEARINGS°",
        colorR: 255/255.0, colorG: 87/255.0, colorB: 34/255.0, // #ff5722
        description: "Aim a 360° compass between world cities on a round Earth. New 5-arc puzzle every day."
    ),
    OGCard(
        slug: "relic",
        url: "MINTY.RED/RELIC",
        topRightGrey: "5 ARTIFACTS",
        topRightAccent: "DAILY CHALLENGE",
        category: "// ARCHEOLOGY & GEOGRAPHY",
        headline: "RELIC",
        colorR: 168/255.0, colorG: 85/255.0, colorB: 247/255.0, // #a855f7
        description: "Inspect famous ancient treasures, guess what year they were made, and find where they were discovered before time's up."
    ),
    OGCard(
        slug: "metro",
        url: "MINTY.RED/METRO",
        topRightGrey: "5 CITIES",
        topRightAccent: "DAILY CHALLENGE",
        category: "// SUBWAY MAP REFLEX",
        headline: "METRO",
        colorR: 16/255.0, colorG: 185/255.0, colorB: 129/255.0, // #10b981
        description: "Identify cities by their subway systems."
    ),
    OGCard(
        slug: "roots",
        url: "MINTY.RED/ROOTS",
        topRightGrey: "5 NAMES",
        topRightAccent: "DAILY CHALLENGE",
        category: "// SURNAMES & LANGUAGE",
        headline: "ROOTS",
        colorR: 244/255.0, colorG: 63/255.0, colorB: 94/255.0, // #f43f5e
        description: "Trace last names back to their original languages, countries, and historical meanings."
    ),
    OGCard(
        slug: "flagship",
        url: "MINTY.RED/FLAGSHIP",
        topRightGrey: "5 FLAGS",
        topRightAccent: "DAILY VOYAGE",
        category: "// FLAG RECOGNITION",
        headline: "FLAGSHIP",
        colorR: 2/255.0, colorG: 132/255.0, colorB: 199/255.0, // #0284c7
        description: "Test your vexillology by matching national flags to their color distributions before time runs out."
    ),
    OGCard(
        slug: "hub",
        url: "MINTY.RED",
        topRightGrey: "TRY NOW",
        topRightAccent: "FREE IN BROWSER",
        category: "// MICRO ARCADE",
        headline: "MINTY.RED",
        colorR: 16/255.0, colorG: 185/255.0, colorB: 129/255.0, // #10b981
        description: "Fun, fast, free daily games right in your browser.\nFind your favorite."
    )
]

let width = 1200
let height = 630

let outputDir = URL(fileURLWithPath: "public/images/og")
try? FileManager.default.createDirectory(at: outputDir, withIntermediateDirectories: true)

for card in cards {
    let rep = NSBitmapImageRep(
        bitmapDataPlanes: nil,
        pixelsWide: width,
        pixelsHigh: height,
        bitsPerSample: 8,
        samplesPerPixel: 4,
        hasAlpha: true,
        isPlanar: false,
        colorSpaceName: .deviceRGB,
        bytesPerRow: 0,
        bitsPerPixel: 0
    )!
    rep.size = NSSize(width: width, height: height)

    NSGraphicsContext.saveGraphicsState()
    let ctx = NSGraphicsContext(bitmapImageRep: rep)!
    NSGraphicsContext.current = ctx

    // Background #07090e
    let bgColor = NSColor(red: 7/255.0, green: 9/255.0, blue: 14/255.0, alpha: 1.0)
    bgColor.setFill()
    NSRect(x: 0, y: 0, width: width, height: height).fill()

    // Outer subtle border
    let borderColor = NSColor(red: 30/255.0, green: 41/255.0, blue: 59/255.0, alpha: 0.9)
    let borderPath = NSBezierPath(rect: NSRect(x: 0.5, y: 0.5, width: Double(width) - 1, height: Double(height) - 1))
    borderColor.setStroke()
    borderPath.lineWidth = 1
    borderPath.stroke()

    // Top Bar Divider line
    let dividerColor = NSColor(red: 30/255.0, green: 41/255.0, blue: 59/255.0, alpha: 0.8)
    let divider = NSBezierPath()
    divider.move(to: NSPoint(x: 80, y: height - 130))
    divider.line(to: NSPoint(x: width - 80, y: height - 130))
    dividerColor.setStroke()
    divider.lineWidth = 1
    divider.stroke()

    // 1. Top Left URL
    let urlFont = NSFont.systemFont(ofSize: 28, weight: .black)
    let urlAttr: [NSAttributedString.Key: Any] = [
        .font: urlFont,
        .foregroundColor: NSColor.white,
        .kern: 1.2
    ]
    card.url.draw(at: NSPoint(x: 80, y: height - 100), withAttributes: urlAttr)

    // 2. Top Right Badges
    let badgeFont = NSFont.monospacedSystemFont(ofSize: 18, weight: .semibold)
    let badgeGreyAttr: [NSAttributedString.Key: Any] = [
        .font: badgeFont,
        .foregroundColor: NSColor(red: 148/255.0, green: 163/255.0, blue: 184/255.0, alpha: 1.0)
    ]
    let sepAttr: [NSAttributedString.Key: Any] = [
        .font: badgeFont,
        .foregroundColor: NSColor(red: 71/255.0, green: 85/255.0, blue: 105/255.0, alpha: 1.0)
    ]
    let accentColor = NSColor(red: card.colorR, green: card.colorG, blue: card.colorB, alpha: 1.0)
    let badgeAccentAttr: [NSAttributedString.Key: Any] = [
        .font: badgeFont,
        .foregroundColor: accentColor
    ]

    let rightString = NSMutableAttributedString(string: card.topRightGrey + "  ", attributes: badgeGreyAttr)
    rightString.append(NSAttributedString(string: "//  ", attributes: sepAttr))
    rightString.append(NSAttributedString(string: card.topRightAccent, attributes: badgeAccentAttr))
    let rightSize = rightString.size()
    rightString.draw(at: NSPoint(x: Double(width - 80) - rightSize.width, y: Double(height - 96)))

    // 3. Category Tag
    let catFont = NSFont.monospacedSystemFont(ofSize: 16, weight: .bold)
    let catAttr: [NSAttributedString.Key: Any] = [
        .font: catFont,
        .foregroundColor: accentColor,
        .kern: 2.0
    ]
    card.category.draw(at: NSPoint(x: 80, y: height - 235), withAttributes: catAttr)

    // 4. Headline
    let headFont = NSFont.systemFont(ofSize: 88, weight: .black)
    let headAttr: [NSAttributedString.Key: Any] = [
        .font: headFont,
        .foregroundColor: NSColor.white,
        .kern: -0.5
    ]
    card.headline.draw(at: NSPoint(x: 80, y: height - 345), withAttributes: headAttr)

    // 5. Description
    let descStyle = NSMutableParagraphStyle()
    descStyle.lineSpacing = 12
    let descFont = NSFont.systemFont(ofSize: 32, weight: .regular)
    let descAttr: [NSAttributedString.Key: Any] = [
        .font: descFont,
        .foregroundColor: NSColor(red: 203/255.0, green: 213/255.0, blue: 225/255.0, alpha: 1.0),
        .paragraphStyle: descStyle
    ]
    let descWidth: Int = card.slug == "bearings" ? 700 : 1040
    let descRect = NSRect(x: 80, y: height - 510, width: descWidth, height: 140)
    card.description.draw(in: descRect, withAttributes: descAttr)

    // 6. Actual 3D Globe Asset Displaying London to Giza for Bearings
    if card.slug == "bearings" {
        let cx: CGFloat = 975
        let cy: CGFloat = 265
        let outerR: CGFloat = 155

        struct GlobePath: Decodable {
            let points: [[Double]]
            let closed: Bool
        }
        struct GlobeData: Decodable {
            let size: Double
            let radius: Double
            let graticule: [GlobePath]
            let equator: [GlobePath]
            let land: [GlobePath]
            let rhumb: [GlobePath]
            let greatCircle: [GlobePath]
            let origin: [Double]?
            let dest: [Double]?
        }

        let globeData: GlobeData? = {
            let url = URL(fileURLWithPath: "/tmp/bearings-og-globe.json")
            guard let data = try? Data(contentsOf: url) else { return nil }
            return try? JSONDecoder().decode(GlobeData.self, from: data)
        }()

        let globeSize = CGFloat(globeData?.size ?? 320.0)
        let halfSize = globeSize / 2.0
        func mapPt(_ p: [Double]) -> NSPoint {
            return NSPoint(x: cx - halfSize + CGFloat(p[0]), y: cy + halfSize - CGFloat(p[1]))
        }
        func makeBezier(_ items: [GlobePath]) -> NSBezierPath {
            let path = NSBezierPath()
            for item in items {
                guard let first = item.points.first else { continue }
                path.move(to: mapPt(first))
                for pt in item.points.dropFirst() {
                    path.line(to: mapPt(pt))
                }
                if item.closed {
                    path.close()
                }
            }
            return path
        }

        NSGraphicsContext.saveGraphicsState()
        let clipCircle = NSBezierPath(ovalIn: NSRect(x: cx - outerR, y: cy - outerR, width: outerR * 2, height: outerR * 2))
        clipCircle.addClip()

        // 1. Ocean radial gradient
        let oceanGrad = NSGradient(colorsAndLocations:
            (NSColor(red: 18/255.0, green: 24/255.0, blue: 38/255.0, alpha: 1.0), 0.0),
            (NSColor(red: 11/255.0, green: 15/255.0, blue: 24/255.0, alpha: 1.0), 0.65),
            (NSColor(red: 5/255.0, green: 7/255.0, blue: 11/255.0, alpha: 1.0), 1.0)
        )
        oceanGrad?.draw(fromCenter: NSPoint(x: cx - 24, y: cy + 24), radius: 8, toCenter: NSPoint(x: cx, y: cy), radius: outerR + 8, options: [.drawsAfterEndingLocation])

        if let g = globeData {
            // 2. Graticule
            let gratPath = makeBezier(g.graticule)
            NSColor(red: 30/255.0, green: 37/255.0, blue: 54/255.0, alpha: 1.0).setStroke()
            gratPath.lineWidth = 1.0
            gratPath.stroke()

            // 3. Equator
            let eqPath = makeBezier(g.equator)
            NSColor(red: 51/255.0, green: 65/255.0, blue: 85/255.0, alpha: 1.0).setStroke()
            eqPath.lineWidth = 1.3
            eqPath.stroke()

            // 4. Continents
            let landPath = makeBezier(g.land)
            NSColor(red: 26/255.0, green: 32/255.0, blue: 48/255.0, alpha: 1.0).setFill()
            landPath.fill()
            NSColor(red: 49/255.0, green: 58/255.0, blue: 82/255.0, alpha: 1.0).setStroke()
            landPath.lineWidth = 1.0
            landPath.stroke()

            // 5. Dashed Sky-Blue Flat Rhumb Line
            let rhumbPath = makeBezier(g.rhumb)
            let pattern: [CGFloat] = [7, 5]
            rhumbPath.setLineDash(pattern, count: 2, phase: 0)
            NSColor(red: 56/255.0, green: 189/255.0, blue: 248/255.0, alpha: 0.85).setStroke()
            rhumbPath.lineWidth = 2.6
            rhumbPath.stroke()

            // 6. Glowing Orange Great-Circle Geodesic Arc
            NSGraphicsContext.saveGraphicsState()
            let arcGlow = NSShadow()
            arcGlow.shadowColor = accentColor
            arcGlow.shadowBlurRadius = 10
            arcGlow.set()
            let gcPath = makeBezier(g.greatCircle)
            accentColor.setStroke()
            gcPath.lineWidth = 4.5
            gcPath.lineCapStyle = .round
            gcPath.stroke()
            NSGraphicsContext.restoreGraphicsState()

            // 7. London (Orange) & Giza (Sky Blue) Pins + Labels
            let labelFont = NSFont.monospacedSystemFont(ofSize: 12, weight: .bold)
            if let orig = g.origin {
                let p = mapPt(orig)
                NSColor(red: 255/255.0, green: 87/255.0, blue: 34/255.0, alpha: 0.32).setFill()
                NSBezierPath(ovalIn: NSRect(x: p.x - 11, y: p.y - 11, width: 22, height: 22)).fill()
                accentColor.setFill()
                let dot = NSBezierPath(ovalIn: NSRect(x: p.x - 5.5, y: p.y - 5.5, width: 11, height: 11))
                dot.fill()
                NSColor.white.setStroke()
                dot.lineWidth = 2
                dot.stroke()
                "LONDON".draw(at: NSPoint(x: p.x - 24, y: p.y + 13), withAttributes: [
                    .font: labelFont,
                    .foregroundColor: NSColor.white
                ])
            }
            if let dest = g.dest {
                let p = mapPt(dest)
                NSColor(red: 56/255.0, green: 189/255.0, blue: 248/255.0, alpha: 0.32).setFill()
                NSBezierPath(ovalIn: NSRect(x: p.x - 11, y: p.y - 11, width: 22, height: 22)).fill()
                NSColor(red: 56/255.0, green: 189/255.0, blue: 248/255.0, alpha: 1.0).setFill()
                let dot = NSBezierPath(ovalIn: NSRect(x: p.x - 5.5, y: p.y - 5.5, width: 11, height: 11))
                dot.fill()
                NSColor.white.setStroke()
                dot.lineWidth = 2
                dot.stroke()
                "GIZA".draw(at: NSPoint(x: p.x - 14, y: p.y - 24), withAttributes: [
                    .font: labelFont,
                    .foregroundColor: NSColor(red: 186/255.0, green: 230/255.0, blue: 253/255.0, alpha: 1.0)
                ])
            }
        }

        // 8. Atmosphere Rim Corona
        let rimGrad = NSGradient(colorsAndLocations:
            (NSColor(red: 255/255.0, green: 87/255.0, blue: 34/255.0, alpha: 0.0), 0.78),
            (NSColor(red: 255/255.0, green: 87/255.0, blue: 34/255.0, alpha: 0.28), 1.0)
        )
        rimGrad?.draw(fromCenter: NSPoint(x: cx, y: cy), radius: outerR * 0.78, toCenter: NSPoint(x: cx, y: cy), radius: outerR, options: [])

        NSGraphicsContext.restoreGraphicsState()

        // Crisp outer lens ring
        NSColor(red: 255/255.0, green: 87/255.0, blue: 34/255.0, alpha: 0.55).setStroke()
        clipCircle.lineWidth = 2.5
        clipCircle.stroke()
    }

    NSGraphicsContext.restoreGraphicsState()

    if let pngData = rep.representation(using: .png, properties: [:]) {
        let fileURL = outputDir.appendingPathComponent("\(card.slug).png")
        try? pngData.write(to: fileURL)
        print("Generated \(fileURL.path) (\(pngData.count) bytes)")
    }
}

print("All 8 OG images generated successfully!")
