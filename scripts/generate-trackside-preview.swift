import AppKit
import Foundation

let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
let sourceURL = root.appendingPathComponent("assets/branding/trackside-icon-source.png")
let outputURL = root.appendingPathComponent("public/trackside-social-preview.png")
guard let icon = NSImage(contentsOf: sourceURL) else { fatalError("Missing approved icon source") }

let size = NSSize(width: 1200, height: 630)
let canvas = NSImage(size: size)
canvas.lockFocus()
NSColor(calibratedRed: 0.09, green: 0.10, blue: 0.14, alpha: 1).setFill()
NSRect(origin: .zero, size: size).fill()

let gradient = NSGradient(starting: NSColor(calibratedRed: 0.17, green: 0.04, blue: 0.08, alpha: 1), ending: NSColor(calibratedRed: 0.32, green: 0.04, blue: 0.09, alpha: 1))!
gradient.draw(in: NSRect(origin: .zero, size: size), angle: 0)
icon.draw(in: NSRect(x: 70, y: 100, width: 430, height: 430), from: .zero, operation: .sourceOver, fraction: 1)

let white = NSColor.white
let subtitleColor = NSColor(calibratedRed: 0.94, green: 0.91, blue: 0.92, alpha: 1)
("Trackside Coach" as NSString).draw(at: NSPoint(x: 550, y: 330), withAttributes: [
  .font: NSFont.systemFont(ofSize: 66, weight: .bold), .foregroundColor: white,
])
("Training plans, workouts," as NSString).draw(at: NSPoint(x: 555, y: 245), withAttributes: [
  .font: NSFont.systemFont(ofSize: 31, weight: .medium), .foregroundColor: subtitleColor,
])
("mileage & athlete logs" as NSString).draw(at: NSPoint(x: 555, y: 201), withAttributes: [
  .font: NSFont.systemFont(ofSize: 31, weight: .medium), .foregroundColor: subtitleColor,
])
canvas.unlockFocus()

guard let tiff = canvas.tiffRepresentation,
      let bitmap = NSBitmapImageRep(data: tiff),
      let png = bitmap.representation(using: .png, properties: [:]) else {
  fatalError("Could not render social preview")
}
try png.write(to: outputURL)
let resize = Process()
resize.executableURL = URL(fileURLWithPath: "/usr/bin/sips")
resize.arguments = ["-z", "630", "1200", outputURL.path]
try resize.run()
resize.waitUntilExit()
if resize.terminationStatus != 0 { fatalError("Could not resize social preview") }
