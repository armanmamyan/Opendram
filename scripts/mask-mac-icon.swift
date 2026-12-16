import AppKit

guard CommandLine.arguments.count >= 3 else {
  FileHandle.standardError.write(Data("usage: mask-mac-icon.swift <src.png> <dest.png>\n".utf8))
  exit(1)
}

let srcPath = CommandLine.arguments[1]
let destPath = CommandLine.arguments[2]
// Apple Developer Forums: 1024 canvas, 824 tile, 185.4 radius.
let canvas = CGFloat(1024)
let tile = CGFloat(824)
let radius = CGFloat(185.4)
let inset = (canvas - tile) / 2

guard let src = NSImage(contentsOfFile: srcPath) else {
  FileHandle.standardError.write(Data("could not read \(srcPath)\n".utf8))
  exit(1)
}

let colorSpace = CGColorSpaceCreateDeviceRGB()
guard
  let ctx = CGContext(
    data: nil,
    width: Int(canvas),
    height: Int(canvas),
    bitsPerComponent: 8,
    bytesPerRow: 0,
    space: colorSpace,
    bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
  )
else { exit(1) }

ctx.setAllowsAntialiasing(true)
ctx.setShouldAntialias(true)
let rect = CGRect(x: inset, y: inset, width: tile, height: tile)
let path = CGPath(roundedRect: rect, cornerWidth: radius, cornerHeight: radius, transform: nil)
ctx.addPath(path)
ctx.clip()

var srcRect = CGRect(origin: .zero, size: src.size)
guard let cgSrc = src.cgImage(forProposedRect: &srcRect, context: nil, hints: nil) else {
  FileHandle.standardError.write(Data("could not rasterize \(srcPath)\n".utf8))
  exit(1)
}
ctx.interpolationQuality = .high
ctx.draw(cgSrc, in: rect)

guard let image = ctx.makeImage() else { exit(1) }
let rep = NSBitmapImageRep(cgImage: image)
rep.size = NSSize(width: canvas, height: canvas)
guard let png = rep.representation(using: .png, properties: [:]) else { exit(1) }
do {
  try png.write(to: URL(fileURLWithPath: destPath))
} catch {
  FileHandle.standardError.write(Data("\(error)\n".utf8))
  exit(1)
}
