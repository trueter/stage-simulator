// A MIDI device that exists only as a program. macOS shows it to MadMapper and others like one that is plugged in.
// Every line that comes in is a message to send, as hex. Every line that goes out is what a program sent to the device. It goes away with the program that started it.
import CoreMIDI
import Foundation

setvbuf(stdout, nil, _IOLBF, 0)
let name = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "APC mini mk2 Control"

func must(_ status: OSStatus, _ what: String) {
    if status != noErr {
        FileHandle.standardError.write("\(what) failed (\(status))\n".data(using: .utf8)!)
        exit(1)
    }
}

var client = MIDIClientRef(), source = MIDIEndpointRef(), destination = MIDIEndpointRef()
must(MIDIClientCreateWithBlock("Virtual Akai" as CFString, &client, nil), "Opening MIDI")
must(MIDISourceCreate(client, name as CFString, &source), "Making the output")
must(MIDIDestinationCreateWithBlock(client, name as CFString, &destination) { list, _ in
    for packet in list.unsafeSequence() {
        let bytes = packet.bytes().map { String(format: "%02x", $0) }.joined()
        print(bytes)
    }
}, "Making the input")
// The same number every time, so that a program knows the device again
for (end, id) in [(source, Int32(0x57_4e_01)), (destination, Int32(0x57_4e_02))] {
    MIDIObjectSetIntegerProperty(end, kMIDIPropertyUniqueID, id)
    MIDIObjectSetStringProperty(end, kMIDIPropertyManufacturer, "AKAI" as CFString)
    MIDIObjectSetStringProperty(end, kMIDIPropertyModel, "APC mini mk2" as CFString)
}
print("ready")

while let line = readLine() {
    var bytes = [UInt8](), rest = Substring(line)
    while rest.count >= 2 {
        guard let byte = UInt8(rest.prefix(2), radix: 16) else { break }
        bytes.append(byte)
        rest = rest.dropFirst(2)
    }
    if bytes.isEmpty || bytes.count > 200 { continue }
    var list = MIDIPacketList()
    let packet = MIDIPacketListInit(&list)
    _ = MIDIPacketListAdd(&list, MemoryLayout<MIDIPacketList>.size, packet, 0, bytes.count, bytes)
    MIDIReceived(source, &list)
}
