import zlib, struct, math, os

def create_png(width, height, rgba_data):
    png = bytearray(b'\x89PNG\r\n\x1a\n')
    ihdr_data = struct.pack('>IIBBBBB', width, height, 8, 6, 0, 0, 0)
    ihdr_crc = zlib.crc32(b'IHDR' + ihdr_data) & 0xffffffff
    png.extend(struct.pack('>I4s', len(ihdr_data), b'IHDR'))
    png.extend(ihdr_data)
    png.extend(struct.pack('>I', ihdr_crc))
    
    stride = width * 4
    raw_scanlines = bytearray()
    for y in range(height):
        raw_scanlines.append(0)
        start = y * stride
        raw_scanlines.extend(rgba_data[start:start+stride])
        
    compressed = zlib.compress(bytes(raw_scanlines), 9)
    idat_crc = zlib.crc32(b'IDAT' + compressed) & 0xffffffff
    png.extend(struct.pack('>I4s', len(compressed), b'IDAT'))
    png.extend(compressed)
    png.extend(struct.pack('>I', idat_crc))
    
    iend_crc = zlib.crc32(b'IEND') & 0xffffffff
    png.extend(struct.pack('>I4s', 0, b'IEND'))
    png.extend(struct.pack('>I', iend_crc))
    return bytes(png)

W = 630
H = 500
px = bytearray(W * H * 4)

def blend_pixel(x, y, r, g, b, a=1.0):
    if x < 0 or x >= W or y < 0 or y >= H:
        return
    idx = (y * W + x) * 4
    cur_r, cur_g, cur_b, cur_a = px[idx], px[idx+1], px[idx+2], px[idx+3]
    inv_a = 1.0 - a
    new_r = int(cur_r * inv_a + r * a)
    new_g = int(cur_g * inv_a + g * a)
    new_b = int(cur_b * inv_a + b * a)
    px[idx] = min(255, max(0, new_r))
    px[idx+1] = min(255, max(0, new_g))
    px[idx+2] = min(255, max(0, new_b))
    px[idx+3] = 255

def draw_glow(cx, cy, radius, r, g, b, max_alpha=0.6):
    r_ceil = int(math.ceil(radius))
    min_x = max(0, int(cx - r_ceil))
    max_x = min(W - 1, int(cx + r_ceil))
    min_y = max(0, int(cy - r_ceil))
    max_y = min(H - 1, int(cy + r_ceil))
    for y in range(min_y, max_y + 1):
        for x in range(min_x, max_x + 1):
            d = math.hypot(x - cx, y - cy)
            if d <= radius:
                factor = (1.0 - d / radius) ** 1.8
                blend_pixel(x, y, r, g, b, max_alpha * factor)

def draw_circle(cx, cy, radius, r, g, b, alpha=1.0, fill=True, width=1):
    r_ceil = int(math.ceil(radius + (width if not fill else 0)))
    min_x = max(0, int(cx - r_ceil))
    max_x = min(W - 1, int(cx + r_ceil))
    min_y = max(0, int(cy - r_ceil))
    max_y = min(H - 1, int(cy + r_ceil))
    for y in range(min_y, max_y + 1):
        for x in range(min_x, max_x + 1):
            d = math.hypot(x - cx, y - cy)
            if fill:
                if d <= radius:
                    blend_pixel(x, y, r, g, b, alpha)
                elif d <= radius + 1.0:
                    edge = (radius + 1.0 - d)
                    blend_pixel(x, y, r, g, b, alpha * edge)
            else:
                dist_to_ring = abs(d - radius)
                if dist_to_ring <= width / 2.0:
                    blend_pixel(x, y, r, g, b, alpha)
                elif dist_to_ring <= width / 2.0 + 1.0:
                    edge = (width / 2.0 + 1.0 - dist_to_ring)
                    blend_pixel(x, y, r, g, b, alpha * edge)

def draw_line(x0, y0, x1, y1, r, g, b, alpha=1.0):
    dist = math.hypot(x1 - x0, y1 - y0)
    steps = max(1, int(dist * 2.0))
    for s in range(steps + 1):
        t = s / steps
        lx = int(round(x0 + t * (x1 - x0)))
        ly = int(round(y0 + t * (y1 - y0)))
        blend_pixel(lx, ly, r, g, b, alpha)

# 1. Background deep cyber-navy gradient
for y in range(H):
    t_v = y / float(H)
    for x in range(W):
        t_h = x / float(W)
        r = int(5 + 6 * t_v + 10 * (1.0 - t_h))
        g = int(8 + 8 * t_v + 8 * t_h)
        b = int(22 + 25 * t_v + 15 * (1.0 - t_h))
        idx = (y * W + x) * 4
        px[idx] = r
        px[idx+1] = g
        px[idx+2] = b
        px[idx+3] = 255

# 2. Cyan & Purple Ambient Nebulae Glows
draw_glow(140, 160, 260, 0, 240, 255, max_alpha=0.18)   # Neon Cyan
draw_glow(480, 360, 280, 168, 85, 247, max_alpha=0.22) # Quantum Purple
draw_glow(315, 250, 200, 251, 191, 36, max_alpha=0.12) # Gold Ancient Core

# 3. Tactical Radar / Coordinate Grid lines
grid_step = 42
for x in range(0, W, grid_step):
    for y in range(H):
        blend_pixel(x, y, 30, 58, 138, 0.22)
for y in range(0, H, grid_step):
    for x in range(W):
        blend_pixel(x, y, 30, 58, 138, 0.22)

# Scanlines
for y in range(0, H, 4):
    for x in range(W):
        blend_pixel(x, y, 0, 0, 0, 0.25)

# 4. Central Vane Vault Stasis Reticle Rings
center_x = 315
center_y = 230
draw_circle(center_x, center_y, 140, 0, 240, 255, alpha=0.35, fill=False, width=1.5)
draw_circle(center_x, center_y, 110, 168, 85, 247, alpha=0.45, fill=False, width=1.5)
draw_circle(center_x, center_y, 80, 251, 191, 36, alpha=0.6, fill=False, width=2.0)

# Golden Relic Stasis Pod in center (Stylized Ankh / Vault Key)
draw_glow(center_x, center_y, 60, 251, 191, 36, max_alpha=0.5)
draw_circle(center_x, center_y, 18, 254, 240, 138, alpha=0.9, fill=False, width=3.0)
draw_circle(center_x, center_y, 6, 255, 255, 255, alpha=1.0, fill=True)

# Reticle Tick Marks
for deg in range(0, 360, 15):
    rad = math.radians(deg)
    r1 = 135
    r2 = 145 if deg % 45 == 0 else 140
    x1 = int(center_x + r1 * math.cos(rad))
    y1 = int(center_y + r1 * math.sin(rad))
    x2 = int(center_x + r2 * math.cos(rad))
    y2 = int(center_y + r2 * math.sin(rad))
    draw_line(x1, y1, x2, y2, 0, 240, 255, 0.8 if deg % 45 == 0 else 0.4)

# 5. Geodesic Flight Laser Arc across coordinates
p0 = (120, 380) # Pin guess point
p1 = (220, 140) # Arc zenith
p2 = (490, 180) # Target origin
for step in range(150):
    t = step / 149.0
    u = 1.0 - t
    bx = (u**2)*p0[0] + 2*u*t*p1[0] + (t**2)*p2[0]
    by = (u**2)*p0[1] + 2*u*t*p1[1] + (t**2)*p2[1]
    # Laser trail
    if (step // 5) % 2 == 0:
        for dx in range(-1, 2):
            for dy in range(-1, 2):
                blend_pixel(int(bx) + dx, int(by) + dy, 0, 240, 255, 0.85)

# User Cyan Crosshair Pin at P0
draw_glow(p0[0], p0[1], 25, 0, 240, 255, max_alpha=0.7)
draw_circle(p0[0], p0[1], 10, 0, 240, 255, alpha=0.9, fill=False, width=2)
draw_circle(p0[0], p0[1], 3, 255, 255, 255, alpha=1.0, fill=True)
draw_line(p0[0] - 16, p0[1], p0[0] + 16, p0[1], 0, 240, 255, 0.8)
draw_line(p0[0], p0[1] - 16, p0[0], p0[1] + 16, 0, 240, 255, 0.8)

# Gold Target Bullseye at P2
draw_glow(p2[0], p2[1], 30, 251, 191, 36, max_alpha=0.8)
draw_circle(p2[0], p2[1], 14, 251, 191, 36, alpha=0.95, fill=False, width=2.5)
draw_circle(p2[0], p2[1], 7, 251, 191, 36, alpha=0.85, fill=False, width=1.5)
draw_circle(p2[0], p2[1], 3, 255, 255, 255, alpha=1.0, fill=True)

# 6. Neon Outer Frame Border
for x in range(W):
    blend_pixel(x, 0, 0, 240, 255, 0.6)
    blend_pixel(x, 1, 0, 240, 255, 0.3)
    blend_pixel(x, H - 1, 0, 240, 255, 0.6)
    blend_pixel(x, H - 2, 0, 240, 255, 0.3)
for y in range(H):
    blend_pixel(0, y, 0, 240, 255, 0.6)
    blend_pixel(1, y, 0, 240, 255, 0.3)
    blend_pixel(W - 1, y, 0, 240, 255, 0.6)
    blend_pixel(W - 2, y, 0, 240, 255, 0.3)

# Save result
output_png = create_png(W, H, px)
with open('relic-cover-630x500.png', 'wb') as f:
    f.write(output_png)

print(f'Successfully generated relic-cover-630x500.png ({len(output_png)} bytes, {W}x{H})')
