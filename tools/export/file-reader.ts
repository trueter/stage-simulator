// The GLB exporter wants the browser's FileReader; this is the part of it that it uses.
(globalThis as any).FileReader ??= class { result?: ArrayBuffer; onloadend?: () => void; readAsArrayBuffer(b: Blob) { void b.arrayBuffer().then(r => { this.result = r; this.onloadend?.(); }); } };
