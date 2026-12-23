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

LINEAR = [(v / 255) ** 2.2 for v in range(256)]
# Light of a strip per metre and of a single light, as in packages/lights/src/pixels.ts, times 10 candela
PER_METRE = {'Star garland': .55, 'Main pyramid': .72, 'Front stage': .7, 'Trees': .3, 'Flowers': .03, 'Why Not sign': .06}
SINGLE = {'Clouds': .35, 'Stars': .03, 'Uplights': .3, 'Umbrellas': .25, 'Front stage': .3, 'Why Not sign': .75}
PIECE = {'Star garland': 2.0, 'Main pyramid': .9, 'Front stage': 1.5, 'Trees': 1.5, 'Flowers': 99, 'Why Not sign': 99}  # metres of strip that share a light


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

    def __init__(self, patch_file, places, wide, tall, longer=3):
        """places: for every light its column, row and number of pixels in the LED picture. longer: times the normal length of strip that one light stands for."""
        self.wide, self.tall, self.size, self.rows, self.lights = wide, tall, 0, [[] for _ in range(tall)], []
        fixtures = json.load(open(patch_file))['fixtures']
        if [f['id'] for f in fixtures if f['id'] in places] != list(places) or len(fixtures) != len(places):
            raise RuntimeError('Scene/scene.json is older or newer than the stage. Run prepare.ts again.')
        for f in fixtures:
            start, count = self.size, len(f['pixels']) if 'pixels' in f else 1
            self.size += f['channels']
            column, row, known = places[f['id']]
            if known != count:
                raise RuntimeError(f"{f['id']} has {count} pixels, but {known} in Scene/scene.json. Run prepare.ts again.")
            if f['kind'] == 'laser':
                continue
            self.rows[row].append((column, start, count))
            group = f['group']
            if 'pixels' not in f:
                at = list(f['position'])
                if group == 'Clouds':
                    at[1] -= .4  # below the cloud, or the cloud would hide its own light
                self.lights.append({'name': f['id'], 'at': at, 'candela': 12.5 * SINGLE.get(group, .3), 'size': .15, 'from': start, 'to': start + 3})
                continue
            pixels, length = f['pixels'], f['length']
            parts = max(1, round(length / PIECE.get(group, 1.2) / longer))
            for k in range(parts):
                a, b = k * count // parts, (k + 1) * count // parts
                if b > a:
                    self.lights.append({'name': f"{f['id']}_{k}", 'at': [sum(p[i] for p in pixels[a:b]) / (b - a) for i in range(3)], 'candela': 12.5 * PER_METRE.get(group, .5) * length / parts, 'size': .03, 'from': start + a * 3, 'to': start + b * 3})
        self.lights.sort(key=lambda light: -light['candela'])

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

    def colours(self, frame):
        """For every light its strongest channel (0 to 1) and its colour with that channel at 1, both linear."""
        out, linear = [], LINEAR.__getitem__
        for light in self.lights:
            a, b = light['from'], light['to']
            rgb = [sum(map(linear, frame[a + c:b:3])) * 3 / (b - a) for c in range(3)]
            top = max(rgb)
            out.append((top, [v / top for v in rgb] if top > 0 else rgb))
        return out
