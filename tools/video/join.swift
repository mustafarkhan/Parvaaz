// Joins the filmed shots with Apple's own exporter, for when Chrome's encoder stalls in cut.js.
//   swift tools/video/join.swift tools/video/domains.json OUT OUT/film.mp4
import AVFoundation
let a = CommandLine.arguments
let dir = URL(fileURLWithPath: a[2])
func json(_ u: URL) -> [String: Any] { try! JSONSerialization.jsonObject(with: Data(contentsOf: u)) as! [String: Any] }
let line = json(URL(fileURLWithPath: a[1]))
let fps = Int32(line["fps"] as! Int)
let film = AVMutableComposition()
let track = film.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid)!
let wait = DispatchSemaphore(value: 0)

/// Wraps the bare pictures of a shot in a file that can be read again.
func wrap(_ name: String) -> AVURLAsset {
  let info = json(dir.appendingPathComponent("\(name).json"))
  let data = try! Data(contentsOf: dir.appendingPathComponent("\(name).h264"))
  let meta = info["meta"] as! [String: Any]
  let head = (meta["description"] as! [Int]).map { UInt8($0) }
  let atoms = ["avcC": Data(head)] as CFDictionary
  var format: CMVideoFormatDescription?
  CMVideoFormatDescriptionCreate(allocator: nil, codecType: kCMVideoCodecType_H264, width: 1920, height: 1080, extensions: [kCMFormatDescriptionExtension_SampleDescriptionExtensionAtoms: atoms] as CFDictionary, formatDescriptionOut: &format)
  let url = dir.appendingPathComponent("\(name)-\(ProcessInfo.processInfo.processIdentifier).mov")
  let w = try! AVAssetWriter(outputURL: url, fileType: .mov)
  let input = AVAssetWriterInput(mediaType: .video, outputSettings: nil, sourceFormatHint: format)
  w.add(input); w.startWriting(); w.startSession(atSourceTime: .zero)
  var at = 0
  for (i, e) in (info["index"] as! [[Int]]).enumerated() {
    let part = data.subdata(in: at..<at + e[0]); at += e[0]
    var block: CMBlockBuffer?
    CMBlockBufferCreateWithMemoryBlock(allocator: nil, memoryBlock: nil, blockLength: part.count, blockAllocator: nil, customBlockSource: nil, offsetToData: 0, dataLength: part.count, flags: 0, blockBufferOut: &block)
    _ = part.withUnsafeBytes { CMBlockBufferReplaceDataBytes(with: $0.baseAddress!, blockBuffer: block!, offsetIntoDestination: 0, dataLength: part.count) }
    var timing = CMSampleTimingInfo(duration: CMTime(value: 1, timescale: fps), presentationTimeStamp: CMTime(value: Int64(i), timescale: fps), decodeTimeStamp: .invalid)
    var size = part.count
    var sample: CMSampleBuffer?
    CMSampleBufferCreateReady(allocator: nil, dataBuffer: block, formatDescription: format, sampleCount: 1, sampleTimingEntryCount: 1, sampleTimingArray: &timing, sampleSizeEntryCount: 1, sampleSizeArray: &size, sampleBufferOut: &sample)
    if e[1] == 0 { let marks = CMSampleBufferGetSampleAttachmentsArray(sample!, createIfNecessary: true)! as NSArray; (marks[0] as! NSMutableDictionary)[kCMSampleAttachmentKey_NotSync as String] = true }
    while !input.isReadyForMoreMediaData { usleep(2000) }
    if !input.append(sample!) { fatalError("\(name): \(w.error!)") }
  }
  input.markAsFinished(); w.finishWriting { wait.signal() }; wait.wait()
  return AVURLAsset(url: url, options: [AVURLAssetPreferPreciseDurationAndTimingKey: true])
}
var end = CMTime.zero
for s in line["shots"] as! [[String: Any]] {
  let clip = wrap(s["name"] as! String)
  let t = { (k: String) in CMTime(value: Int64(((s[k] as! NSNumber).doubleValue * Double(fps)).rounded()), timescale: fps) }
  try! track.insertTimeRange(CMTimeRange(start: t("from"), duration: t("dur")), of: clip.tracks(withMediaType: .video)[0], at: end)
  end = CMTimeAdd(end, t("dur"))
}
let score = AVURLAsset(url: dir.appendingPathComponent("music.wav"))
let sound = film.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)!
try! sound.insertTimeRange(CMTimeRange(start: .zero, duration: CMTimeMinimum(end, score.duration)), of: score.tracks(withMediaType: .audio)[0], at: .zero)
let x = AVAssetExportSession(asset: film, presetName: AVAssetExportPresetHighestQuality)!
x.outputURL = URL(fileURLWithPath: a[3]); x.outputFileType = .mp4; x.shouldOptimizeForNetworkUse = true
let look = AVMutableVideoComposition(propertiesOf: film); look.frameDuration = CMTime(value: 1, timescale: fps); x.videoComposition = look
x.exportAsynchronously { wait.signal() }
while wait.wait(timeout: .now() + 10) == .timedOut { print("joined \(Int(x.progress * 100)) %"); fflush(stdout) }
print(x.status == .completed ? "done, \(CMTimeGetSeconds(end)) seconds" : "failed: \(x.error!)")
