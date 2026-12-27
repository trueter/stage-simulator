"""Live light data for Unreal: takes the frames of tools/bridge and works out the LED picture and the colour of every light.

Knows nothing about Unreal, so test_live_data.py can check it without.
"""
import base64
import json
import os
import socket
import struct
import time
import zlib

from tuning import BEFORE, LINEAR, lights_of, mix, read


class Bridge:
    """The WebSocket of tools/bridge. newest() never waits, so it can be called on every frame of the editor."""

    def __init__(self, port=8090):
        self.port, self.socket, self.buffer, self.open, self.retry, self.frames = port, None, bytearray(), False, 0, 0

    def close(self):
        if self.socket:
            self.socket.close()
        self.socket, self.open, self.retry = None, False, time.time() + 1
        self.buffer.clear()

    def newest(self):
        """The last complete frame that has arrived since the call before, or None."""
        if not self.socket:
            if time.time() < self.retry:
                return None
            try:
                self.socket = socket.create_connection(('127.0.0.1', self.port), timeout=.2)
                key = base64.b64encode(os.urandom(16)).decode()
                self.socket.sendall(f'GET / HTTP/1.1\r\nHost: localhost:{self.port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: {key}\r\n\r\n'.encode())
                self.socket.setblocking(False)
            except OSError:
                self.close()
                return None
        try:
            while True:
                data = self.socket.recv(1 << 20)
                if not data:
                    self.close()
                    return None
                self.buffer += data
        except BlockingIOError:
            pass
        except OSError:
            self.close()
            return None
        if not self.open:
            end = self.buffer.find(b'\r\n\r\n')
            if end < 0:
                return None
            if b' 101 ' not in self.buffer[:end]:
                self.close()
                return None
            del self.buffer[:end + 4]
            self.open = True
        frame, at = None, 0
        while len(self.buffer) >= at + 2:
            size, head = self.buffer[at + 1] & 127, 2
            if size == 126:
                if len(self.buffer) < at + 4:
                    break
                size, head = struct.unpack_from('>H', self.buffer, at + 2)[0], 4
            elif size == 127:
                if len(self.buffer) < at + 10:
                    break
                size, head = struct.unpack_from('>Q', self.buffer, at + 2)[0], 10
            if len(self.buffer) < at + head + size:
                break
            if self.buffer[at] & 15 == 2:
                frame = (at + head, size)
                self.frames += 1
            at += head + size
        frame = frame and bytes(self.buffer[frame[0]:frame[0] + frame[1]])
        del self.buffer[:at]
        return frame


class Stage:
    """The lights of the stage, in the order in which the bridge sends their channels."""

    def __init__(self, patch_file, places, wide, tall, tuning=BEFORE):
        """places: for every light its column, row and number of pixels in the LED picture."""
        self.wide, self.tall, self.size, self.rows = wide, tall, 0, [[] for _ in range(tall)]
        self.fixtures = fixtures = read(patch_file)
        if [f['id'] for f in fixtures if f['id'] in places] != list(places) or len(fixtures) != len(places):
            raise RuntimeError('Scene/scene.json is older or newer than the stage. Run prepare.ts again.')
        for f in fixtures:
            start, count = self.size, len(f['pixels']) if 'pixels' in f else int(f['kind'] != 'machine')
            self.size += f['channels']
            column, row, known = places[f['id']]
            if known != count:
                raise RuntimeError(f"{f['id']} has {count} pixels, but {known} in Scene/scene.json. Run prepare.ts again.")
            if count and f['kind'] != 'laser':
                self.rows[row].append((column, start, count))
        self.lights = lights_of(fixtures, tuning)

    def picture(self, frame):
        """All LEDs as a small PNG, which Unreal can read from memory."""
        raw = bytearray()
        for row in self.rows:
            line = bytearray(1 + self.wide * 3)  # the first byte of a line says that it is not filtered
            for column, start, count in row:
                line[1 + column * 3:1 + (column + count) * 3] = frame[start:start + count * 3]
            raw += line
        parts = [b'\x89PNG\r\n\x1a\n']
        for kind, data in ((b'IHDR', struct.pack('>IIBBBBB', self.wide, self.tall, 8, 2, 0, 0, 0)), (b'IDAT', zlib.compress(bytes(raw), 1)), (b'IEND', b'')):
            parts += [struct.pack('>I', len(data)), kind, data, struct.pack('>I', zlib.crc32(kind + data))]
        return b''.join(parts)

    def colours(self, frame, lights=None):
        """For every light its strongest channel (0 to 1) and its colour with that channel at 1, both linear. lights: another set than its own."""
        value = LINEAR.__getitem__

        def average(a, b):
            return [sum(map(value, frame[a + c:b:3])) * 3 / (b - a) for c in range(3)]
        return [mix(light, average) for light in lights or self.lights]
