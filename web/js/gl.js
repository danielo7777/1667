/* RZ — pomocnicze funkcje WebGL: macierze 4x4, kompilacja shaderów, budowniczy siatek trójkątów.
 * Bez zewnętrznych bibliotek. Układ współrzędnych świata: X = kolumna kafelka, Z = wiersz kafelka, Y = wysokość.
 * Macierze są w kolejności kolumnowej (tak jak wymaga WebGL). */
(function (R) {
  'use strict';

  var M = R.M = {};

  // ---- macierze ----
  M.mul = function (a, b) {
    var o = new Float32Array(16), c, r;
    for (c = 0; c < 4; c++) {
      for (r = 0; r < 4; r++) {
        o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      }
    }
    return o;
  };

  M.perspective = function (fovy, aspect, near, far) {
    var t = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return new Float32Array([
      t / aspect, 0, 0, 0,
      0, t, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0
    ]);
  };

  M.lookAt = function (e, c, up) {
    var zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2];
    var l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
    // x = up × z
    var xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
    l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
    // y = z × x
    var yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return new Float32Array([
      xx, yx, zx, 0,
      xy, yy, zy, 0,
      xz, yz, zz, 0,
      -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1
    ]);
  };

  // Odwrotność macierzy metodą Gaussa-Jordana. Zwraca null dla macierzy osobliwej.
  M.invert = function (m) {
    var a = [], r, c, p, k, t, f, d;
    for (r = 0; r < 4; r++) {
      a[r] = [];
      for (c = 0; c < 4; c++) a[r][c] = m[c * 4 + r];
      for (c = 0; c < 4; c++) a[r][4 + c] = r === c ? 1 : 0;
    }
    for (c = 0; c < 4; c++) {
      p = c;
      for (r = c + 1; r < 4; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
      if (Math.abs(a[p][c]) < 1e-12) return null;
      t = a[c]; a[c] = a[p]; a[p] = t;
      d = a[c][c];
      for (k = 0; k < 8; k++) a[c][k] /= d;
      for (r = 0; r < 4; r++) {
        if (r === c) continue;
        f = a[r][c];
        for (k = 0; k < 8; k++) a[r][k] -= f * a[c][k];
      }
    }
    var o = new Float32Array(16);
    for (r = 0; r < 4; r++) for (c = 0; c < 4; c++) o[c * 4 + r] = a[r][4 + c];
    return o;
  };

  // Mnoży macierz przez punkt (x,y,z,1); zwraca [x,y,z,w].
  M.apply = function (m, x, y, z) {
    return [
      m[0] * x + m[4] * y + m[8] * z + m[12],
      m[1] * x + m[5] * y + m[9] * z + m[13],
      m[2] * x + m[6] * y + m[10] * z + m[14],
      m[3] * x + m[7] * y + m[11] * z + m[15]
    ];
  };

  // ---- kolory ----
  var colCache = {};
  // '#rrggbb' -> [r,g,b] w zakresie 0..1
  M.rgb = function (hex) {
    if (colCache[hex]) return colCache[hex];
    var n = parseInt(hex.slice(1), 16);
    var c = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
    colCache[hex] = c;
    return c;
  };
  M.mix = function (a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };
  M.scale = function (a, k) { return [a[0] * k, a[1] * k, a[2] * k]; };

  // ---- shadery ----
  var VS = [
    'attribute vec3 aPos;',
    'attribute vec3 aNor;',
    'attribute vec3 aCol;',
    'uniform mat4 uVP;',
    'varying vec3 vNor;',
    'varying vec3 vCol;',
    'varying vec3 vPos;',
    'void main() {',
    '  vPos = aPos; vNor = aNor; vCol = aCol;',
    '  gl_Position = uVP * vec4(aPos, 1.0);',
    '}'
  ].join('\n');
  var FS = [
    'precision mediump float;',
    'varying vec3 vNor;',
    'varying vec3 vCol;',
    'varying vec3 vPos;',
    'uniform vec3 uLight;',
    'uniform sampler2D uFog;',
    'uniform vec2 uMap;',
    'void main() {',
    '  vec3 n = normalize(vNor);',
    '  float d = max(dot(n, normalize(uLight)), 0.0);',
    '  float lit = 0.48 + 0.62 * d;',
    '  float lum = texture2D(uFog, vec2(vPos.x / uMap.x, vPos.z / uMap.y)).r;',
    '  float vis = lum > 0.75 ? 1.0 : (lum > 0.25 ? 0.42 : 0.0);',
    '  gl_FragColor = vec4(vCol * lit * vis, 1.0);',
    '}'
  ].join('\n');

  function compile(gl, type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('shader: ' + gl.getShaderInfoLog(s));
    return s;
  }
  M.program = function (gl) {
    var p = gl.createProgram();
    gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, VS));
    gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, FS));
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.bindAttribLocation(p, 1, 'aNor');
    gl.bindAttribLocation(p, 2, 'aCol');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('program: ' + gl.getProgramInfoLog(p));
    return p;
  };

  // ---- budowniczy siatki ----
  // Każdy wierzchołek: pozycja (3), normalna (3), kolor (3) = 9 liczb.
  // Trójkąty płaskie (normalna z iloczynu wektorowego), skierowana na zewnątrz względem punktu `center`.
  function MeshBuilder(cap) {
    this.buf = new Float32Array(cap || 1 << 16);
    this.n = 0;
    this.cx = 0; this.cy = 0; this.cz = 0;
  }
  MeshBuilder.prototype.reset = function () { this.n = 0; };
  MeshBuilder.prototype.reserve = function (k) {
    if (this.n + k <= this.buf.length) return;
    var nb = new Float32Array(Math.max(this.buf.length * 2, this.n + k));
    nb.set(this.buf.subarray(0, this.n));
    this.buf = nb;
  };
  MeshBuilder.prototype.center = function (x, y, z) { this.cx = x; this.cy = y; this.cz = z; return this; };
  MeshBuilder.prototype.vert = function (p, nx, ny, nz, c) {
    this.reserve(9);
    var b = this.buf, i = this.n;
    b[i] = p[0]; b[i + 1] = p[1]; b[i + 2] = p[2];
    b[i + 3] = nx; b[i + 4] = ny; b[i + 5] = nz;
    b[i + 6] = c[0]; b[i + 7] = c[1]; b[i + 8] = c[2];
    this.n = i + 9;
  };
  // Trójkąt z normalną płaską; kierunek ustawiany tak, by wskazywał od `center`.
  MeshBuilder.prototype.tri = function (a, b, c, col) {
    var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    var vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    var l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) return;
    nx /= l; ny /= l; nz /= l;
    var gx = (a[0] + b[0] + c[0]) / 3 - this.cx, gy = (a[1] + b[1] + c[1]) / 3 - this.cy, gz = (a[2] + b[2] + c[2]) / 3 - this.cz;
    if (nx * gx + ny * gy + nz * gz < 0) { nx = -nx; ny = -ny; nz = -nz; }
    this.vert(a, nx, ny, nz, col);
    this.vert(b, nx, ny, nz, col);
    this.vert(c, nx, ny, nz, col);
  };
  // Trójkąt z jawną normalną (np. dla powierzchni poziomych).
  MeshBuilder.prototype.triN = function (a, b, c, n, col) {
    this.vert(a, n[0], n[1], n[2], col);
    this.vert(b, n[0], n[1], n[2], col);
    this.vert(c, n[0], n[1], n[2], col);
  };
  // Czworokąt (cyklicznie) jako dwa trójkąty.
  MeshBuilder.prototype.quad = function (a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); };

  // Pudełko o środku (cx,cy,cz), rozmiarach sx,sy,sz i obrocie wokół osi Y.
  MeshBuilder.prototype.box = function (cx, cy, cz, sx, sy, sz, col, yaw) {
    var cs = Math.cos(yaw || 0), sn = Math.sin(yaw || 0), k, p = [];
    for (k = 0; k < 8; k++) {
      var lx = (k & 1 ? 0.5 : -0.5) * sx, ly = (k & 2 ? 0.5 : -0.5) * sy, lz = (k & 4 ? 0.5 : -0.5) * sz;
      p.push([cx + lx * cs + lz * sn, cy + ly, cz - lx * sn + lz * cs]);
    }
    var prev = this.center(cx, cy, cz);
    this.quad(p[1], p[3], p[7], p[5], col);
    this.quad(p[0], p[4], p[6], p[2], col);
    this.quad(p[2], p[6], p[7], p[3], col);
    this.quad(p[0], p[1], p[5], p[4], col);
    this.quad(p[4], p[5], p[7], p[6], col);
    this.quad(p[0], p[2], p[3], p[1], col);
    return prev;
  };

  // Dach dwuspadowy nad prostokątem wx×wz; kalenica wzdłuż Z (ridgeZ) albo wzdłuż X.
  MeshBuilder.prototype.gable = function (cx, y0, cz, wx, wz, h, ridgeZ, col) {
    var hx = wx / 2, hz = wz / 2;
    this.center(cx, y0 + h / 3, cz);
    if (ridgeZ) {
      var A = [cx - hx, y0, cz - hz], B = [cx + hx, y0, cz - hz], C = [cx + hx, y0, cz + hz], D = [cx - hx, y0, cz + hz];
      var R1 = [cx, y0 + h, cz - hz], R2 = [cx, y0 + h, cz + hz];
      this.quad(A, D, R2, R1, col);
      this.quad(B, R1, R2, C, col);
      this.tri(A, B, R1, col);
      this.tri(D, R2, C, col);
    } else {
      var A2 = [cx - hx, y0, cz - hz], B2 = [cx + hx, y0, cz - hz], C2 = [cx + hx, y0, cz + hz], D2 = [cx - hx, y0, cz + hz];
      var S1 = [cx - hx, y0 + h, cz], S2 = [cx + hx, y0 + h, cz];
      this.quad(A2, B2, S2, S1, col);
      this.quad(D2, S1, S2, C2, col);
      this.tri(A2, S1, D2, col);
      this.tri(B2, C2, S2, col);
    }
  };

  // Walec o osi 'x' | 'y' | 'z', środek (cx,cy,cz), promień r, długość len, obrót yaw wokół Y.
  MeshBuilder.prototype.cylinder = function (cx, cy, cz, r, len, axis, seg, col, yaw) {
    var cs = Math.cos(yaw || 0), sn = Math.sin(yaw || 0);
    var ax, u, v;
    if (axis === 'x') { ax = [1, 0, 0]; u = [0, 1, 0]; v = [0, 0, 1]; }
    else if (axis === 'z') { ax = [0, 0, 1]; u = [1, 0, 0]; v = [0, 1, 0]; }
    else { ax = [0, 1, 0]; u = [1, 0, 0]; v = [0, 0, 1]; }
    function rot(p) { return [p[0] * cs + p[2] * sn, p[1], -p[0] * sn + p[2] * cs]; }
    ax = rot(ax); u = rot(u); v = rot(v);
    this.center(cx, cy, cz);
    var h = len / 2, i, ring0 = [], ring1 = [];
    for (i = 0; i < seg; i++) {
      var a = (i / seg) * Math.PI * 2, ca = Math.cos(a) * r, sa = Math.sin(a) * r;
      var off = [u[0] * ca + v[0] * sa, u[1] * ca + v[1] * sa, u[2] * ca + v[2] * sa];
      ring0.push([cx - ax[0] * h + off[0], cy - ax[1] * h + off[1], cz - ax[2] * h + off[2]]);
      ring1.push([cx + ax[0] * h + off[0], cy + ax[1] * h + off[1], cz + ax[2] * h + off[2]]);
    }
    var c0 = [cx - ax[0] * h, cy - ax[1] * h, cz - ax[2] * h], c1 = [cx + ax[0] * h, cy + ax[1] * h, cz + ax[2] * h];
    for (i = 0; i < seg; i++) {
      var j = (i + 1) % seg;
      this.quad(ring0[i], ring0[j], ring1[j], ring1[i], col);
      this.tri(c0, ring0[j], ring0[i], col);
      this.tri(c1, ring1[i], ring1[j], col);
    }
  };

  // Stożek: podstawa w (cx,cy,cz) o promieniu r, wierzchołek na wysokości cy+h.
  MeshBuilder.prototype.cone = function (cx, cy, cz, r, h, seg, col) {
    this.center(cx, cy + h / 3, cz);
    var apex = [cx, cy + h, cz], ring = [], i;
    for (i = 0; i < seg; i++) {
      var a = (i / seg) * Math.PI * 2;
      ring.push([cx + Math.cos(a) * r, cy, cz + Math.sin(a) * r]);
    }
    for (i = 0; i < seg; i++) {
      var j = (i + 1) % seg;
      this.tri(apex, ring[i], ring[j], col);
      this.tri([cx, cy, cz], ring[j], ring[i], col);
    }
  };

  // Elipsoid niskiej rozdzielczości (kule, głowy, kamienie); środek (cx,cy,cz), półosie rx,ry,rz.
  MeshBuilder.prototype.blob = function (cx, cy, cz, rx, ry, rz, seg, col) {
    this.center(cx, cy, cz);
    var stacks = Math.max(3, seg >> 1), s, q, grid = [];
    for (s = 0; s <= stacks; s++) {
      var th = Math.PI * s / stacks, row = [];
      for (q = 0; q < seg; q++) {
        var ph = Math.PI * 2 * q / seg;
        row.push([cx + rx * Math.sin(th) * Math.cos(ph), cy + ry * Math.cos(th), cz + rz * Math.sin(th) * Math.sin(ph)]);
      }
      grid.push(row);
    }
    for (s = 0; s < stacks; s++) {
      for (q = 0; q < seg; q++) {
        var q2 = (q + 1) % seg;
        this.quad(grid[s][q], grid[s][q2], grid[s + 1][q2], grid[s + 1][q], col);
      }
    }
  };

  // Płaski wielokąt leżący poziomo (plamy cienia, podstawki zaznaczenia), normalna w górę.
  MeshBuilder.prototype.disc = function (cx, cy, cz, r, seg, col) {
    var up = [0, 1, 0], i, prev = null, first = null;
    for (i = 0; i <= seg; i++) {
      var a = (i / seg) * Math.PI * 2;
      var p = [cx + Math.cos(a) * r, cy, cz + Math.sin(a) * r];
      if (prev) this.triN([cx, cy, cz], prev, p, up, col);
      prev = p; if (!first) first = p;
    }
  };
  // Pierścień poziomy (obwódka zaznaczenia).
  MeshBuilder.prototype.ring = function (cx, cy, cz, r0, r1, seg, col) {
    var up = [0, 1, 0], i;
    for (i = 0; i < seg; i++) {
      var a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2;
      var p0 = [cx + Math.cos(a) * r0, cy, cz + Math.sin(a) * r0], p1 = [cx + Math.cos(b) * r0, cy, cz + Math.sin(b) * r0];
      var q0 = [cx + Math.cos(a) * r1, cy, cz + Math.sin(a) * r1], q1 = [cx + Math.cos(b) * r1, cy, cz + Math.sin(b) * r1];
      this.triN(p0, p1, q1, up, col);
      this.triN(p0, q1, q0, up, col);
    }
  };

  // Tworzy bufor GPU dla budowniczego (kopia danych przy każdym wywołaniu uploadu).
  M.uploadArray = function (gl, vbo, mesh, usage) {
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.buf.subarray(0, mesh.n), usage);
  };

  M.MeshBuilder = MeshBuilder;
})(RZ);
