import zlib, struct, math, os

def create_png(width, height, rgba_data):
    # PNG signature
    png = bytearray(b'\x89PNG\r\n\x1a\n')
    
    # IHDR chunk
    ihdr_data = struct.pack('>IIBBBBB', width, height, 8, 6, 0, 0, 0)
    ihdr_crc = zlib.crc32(b'IHDR' + ihdr_data) & 0xffffffff
    png.extend(struct.pack('>I4s', len(ihdr_data), b'IHDR'))
    png.extend(ihdr_data)
    png.extend(struct.pack('>I', ihdr_crc))
    
    # IDAT chunk (filter byte 0 = None for each row)
    stride = width * 4
    raw_scanlines = bytearray()
    for y in range(height):
        raw_scanlines.append(0) # filter byte None
        start = y * stride
        raw_scanlines.extend(rgba_data[start:start+stride])
        
    compressed = zlib.compress(bytes(raw_scanlines), 9)
    idat_crc = zlib.crc32(b'IDAT' + compressed) & 0xffffffff
    png.extend(struct.pack('>I4s', len(compressed), b'IDAT'))
    png.extend(compressed)
    png.extend(struct.pack('>I', idat_crc))
    
    # IEND chunk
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

def draw_line(x0, y0, x1, y1, r, g, b, alpha=1.0, width=1.0):
    dist = math.hypot(x1 - x0, y1 - y0)
    steps = max(1, int(dist * 2.5))
    for s in range(steps + 1):
        t = s / steps
        lx = x0 + t * (x1 - x0)
        ly = y0 + t * (y1 - y0)
        if width <= 1.0:
            blend_pixel(int(round(lx)), int(round(ly)), r, g, b, alpha)
        else:
            hw = int(math.ceil(width / 2.0))
            for dx in range(-hw, hw + 1):
                for dy in range(-hw, hw + 1):
                    if math.hypot(dx, dy) <= width / 2.0:
                        blend_pixel(int(round(lx + dx)), int(round(ly + dy)), r, g, b, alpha)

# 1. Background gradient (Deep Charcoal / Slate #0b0c0e -> #14171f -> #07080a)
for y in range(H):
    for x in range(W):
        ny = y / float(H)
        nx = x / float(W)
        dist_c = math.hypot(nx - 0.5, ny - 0.45)
        # Deep radial tone
        base_r = int(11 + 10 * (1.0 - min(1.0, dist_c * 1.2)))
        base_g = int(12 + 12 * (1.0 - min(1.0, dist_c * 1.2)))
        base_b = int(15 + 20 * (1.0 - min(1.0, dist_c * 1.2)))
        idx = (y * W + x) * 4
        px[idx] = base_r
        px[idx+1] = base_g
        px[idx+2] = base_b
        px[idx+3] = 255

# 2. Subtle Coordinate Grid & Globe Parallels/Meridians
grid_color = (30, 41, 59)
for gx in range(25, W, 45):
    for gy in range(0, H, 3):
        blend_pixel(gx, gy, 35, 45, 65, 0.25)
for gy in range(25, H, 45):
    for gx in range(0, W, 3):
        blend_pixel(gx, gy, 35, 45, 65, 0.25)

# Center of Compass / Globe (Right-Center composition)
dial_cx = 315
dial_cy = 230

# Ambient Orange / Amber Core Glow
draw_glow(dial_cx, dial_cy, 180, 255, 87, 34, max_alpha=0.20)
draw_glow(dial_cx, dial_cy, 90, 255, 140, 0, max_alpha=0.32)

# Outer Compass Ring Bezel
draw_circle(dial_cx, dial_cy, 155, 30, 41, 59, alpha=0.8, fill=False, width=2)
draw_circle(dial_cx, dial_cy, 148, 51, 65, 85, alpha=0.5, fill=False, width=1)
draw_circle(dial_cx, dial_cy, 140, 20, 24, 33, alpha=0.9, fill=True)
draw_circle(dial_cx, dial_cy, 138, 255, 87, 34, alpha=0.35, fill=False, width=1.5)

# Compass Dial Tick Marks (Swiss Precision Ticks every 5 and 15 degrees)
for deg in range(0, 360, 5):
    rad = math.radians(deg - 90)
    cos_a = math.cos(rad)
    sin_a = math.sin(rad)
    
    if deg % 90 == 0:
        # Major Cardinal (N, E, S, W)
        r_inner = 118
        r_outer = 136
        draw_line(dial_cx + cos_a * r_inner, dial_cy + sin_a * r_inner,
                  dial_cx + cos_a * r_outer, dial_cy + sin_a * r_outer,
                  255, 87, 34, alpha=1.0, width=2.5)
    elif deg % 30 == 0:
        # 30-deg increments
        r_inner = 122
        r_outer = 136
        draw_line(dial_cx + cos_a * r_inner, dial_cy + sin_a * r_inner,
                  dial_cx + cos_a * r_outer, dial_cy + sin_a * r_outer,
                  255, 170, 50, alpha=0.85, width=1.5)
    elif deg % 10 == 0:
        r_inner = 126
        r_outer = 136
        draw_line(dial_cx + cos_a * r_inner, dial_cy + sin_a * r_inner,
                  dial_cx + cos_a * r_outer, dial_cy + sin_a * r_outer,
                  148, 163, 184, alpha=0.6, width=1.0)
    else:
        r_inner = 130
        r_outer = 136
        draw_line(dial_cx + cos_a * r_inner, dial_cy + sin_a * r_inner,
                  dial_cx + cos_a * r_outer, dial_cy + sin_a * r_outer,
                  100, 116, 139, alpha=0.4, width=0.8)

# Inner Globe / Radar Projection Disc
draw_circle(dial_cx, dial_cy, 110, 11, 15, 23, alpha=1.0, fill=True)
draw_circle(dial_cx, dial_cy, 110, 51, 65, 85, alpha=0.6, fill=False, width=1)

# Orthographic Globe Lat/Lon Grid lines inside
for r_lat in [35, 70, 95]:
    draw_circle(dial_cx, dial_cy, r_lat, 30, 41, 59, alpha=0.4, fill=False, width=1)
draw_line(dial_cx - 110, dial_cy, dial_cx + 110, dial_cy, 30, 41, 59, alpha=0.5, width=1)
draw_line(dial_cx, dial_cy - 110, dial_cx, dial_cy + 110, 30, 41, 59, alpha=0.5, width=1)

# Geodesic Great-Circle Curved Arc Across Dial (e.g. from 210° to 45°)
# Quadratic / Bezier Curve
p_start = (dial_cx - 65, dial_cy + 40)
p_control = (dial_cx - 20, dial_cy - 75)
p_end = (dial_cx + 70, dial_cy - 50)

# Geodesic Glowing Path
for step in range(120):
    t = step / 119.0
    u = 1.0 - t
    bx = (u**2) * p_start[0] + 2 * u * t * p_control[0] + (t**2) * p_end[0]
    by = (u**2) * p_start[1] + 2 * u * t * p_control[1] + (t**2) * p_end[1]
    
    # Solid glowing arc line
    draw_glow(bx, by, 7, 255, 87, 34, max_alpha=0.4)
    for dx in range(-1, 2):
        for dy in range(-1, 2):
            blend_pixel(int(bx) + dx, int(by) + dy, 255, 140, 0, 0.9)

# Origin and Destination Waypoint Pins
draw_glow(p_start[0], p_start[1], 15, 56, 189, 248, max_alpha=0.7)
draw_circle(p_start[0], p_start[1], 5, 255, 255, 255, alpha=1.0)
draw_circle(p_start[0], p_start[1], 2, 56, 189, 248, alpha=1.0)

draw_glow(p_end[0], p_end[1], 18, 52, 211, 153, max_alpha=0.8)
draw_circle(p_end[0], p_end[1], 6, 255, 255, 255, alpha=1.0)
draw_circle(p_end[0], p_end[1], 3, 52, 211, 153, alpha=1.0)

# Compass Heading Needle (Pointing at 048° North-East True Azimuth)
needle_deg = 48.0
needle_rad = math.radians(needle_deg - 90)
n_tip_x = dial_cx + math.cos(needle_rad) * 98
n_tip_y = dial_cy + math.sin(needle_rad) * 98
tail_rad = math.radians(needle_deg + 90)
n_tail_x = dial_cx + math.cos(tail_rad) * 35
n_tail_y = dial_cy + math.sin(tail_rad) * 35

perp_rad = math.radians(needle_deg)
w_needle = 6.5
left_x = dial_cx + math.cos(perp_rad) * w_needle
left_y = dial_cy + math.sin(perp_rad) * w_needle
right_x = dial_cx - math.cos(perp_rad) * w_needle
right_y = dial_cy - math.sin(perp_rad) * w_needle

# Draw needle polygon
draw_glow(n_tip_x, n_tip_y, 14, 255, 87, 34, max_alpha=0.7)
draw_line(left_x, left_y, n_tip_x, n_tip_y, 255, 87, 34, alpha=1.0, width=2)
draw_line(right_x, right_y, n_tip_x, n_tip_y, 255, 120, 60, alpha=1.0, width=2)
draw_line(left_x, left_y, n_tail_x, n_tail_y, 148, 163, 184, alpha=0.9, width=1.5)
draw_line(right_x, right_y, n_tail_x, n_tail_y, 100, 116, 139, alpha=0.9, width=1.5)

# Center pivot jewel
draw_circle(dial_cx, dial_cy, 8, 255, 87, 34, alpha=1.0, fill=True)
draw_circle(dial_cx, dial_cy, 4, 255, 255, 255, alpha=1.0, fill=True)

# 4. Text & Badges (Rendered via high-res pixel matrix)
# "048° TRUE BEARING" Badge at top of compass
badge_w = 120
badge_h = 24
badge_x = dial_cx - badge_w // 2
badge_y = 42
for bx in range(badge_x, badge_x + badge_w):
    for by in range(badge_y, badge_y + badge_h):
        blend_pixel(bx, by, 20, 24, 33, 0.9)
for bx in range(badge_x, badge_x + badge_w):
    blend_pixel(bx, badge_y, 255, 87, 34, 0.6)
    blend_pixel(bx, badge_y + badge_h - 1, 255, 87, 34, 0.6)
for by in range(badge_y, badge_y + badge_h):
    blend_pixel(badge_x, by, 255, 87, 34, 0.6)
    blend_pixel(badge_x + badge_w - 1, by, 255, 87, 34, 0.6)

# Title Area (Bottom Bar & Header)
# Bottom dark backing bar for readability
for by in range(H - 95, H):
    alpha_grad = (by - (H - 95)) / 95.0
    for bx in range(W):
        blend_pixel(bx, by, 7, 9, 14, 0.85 * alpha_grad)

# Subtle orange separator bar
for bx in range(80, W - 80):
    blend_pixel(bx, H - 90, 255, 87, 34, 0.7)

# Neon Frame Border around image
for x in range(W):
    blend_pixel(x, 0, 255, 87, 34, 0.5)
    blend_pixel(x, H - 1, 255, 87, 34, 0.5)
for y in range(H):
    blend_pixel(0, y, 255, 87, 34, 0.5)
    blend_pixel(W - 1, y, 255, 87, 34, 0.5)

# Save result
output_png = create_png(W, H, px)
with open('bearings-cover-630x500.png', 'wb') as f:
    f.write(output_png)

print(f'Successfully generated bearings-cover-630x500.png ({len(output_png)} bytes, {W}x{H})')
