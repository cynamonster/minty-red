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

W = 500
H = 500
px = bytearray(W * H * 4)

def blend_pixel(x, y, r, g, b, a=1.0):
    if x < 0 or x >= W or y < 0 or y >= H or a <= 0:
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
                if d <= radius - 0.5:
                    blend_pixel(x, y, r, g, b, alpha)
                elif d <= radius + 0.5:
                    edge = (radius + 0.5 - d)
                    blend_pixel(x, y, r, g, b, alpha * edge)
            else:
                dist_to_ring = abs(d - radius)
                if dist_to_ring <= width / 2.0 - 0.5:
                    blend_pixel(x, y, r, g, b, alpha)
                elif dist_to_ring <= width / 2.0 + 0.5:
                    edge = (width / 2.0 + 0.5 - dist_to_ring)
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

def draw_round_rect(x0, y0, w, h, radius, r, g, b, alpha=1.0, fill=True, border_width=1):
    x1 = x0 + w
    y1 = y0 + h
    for y in range(int(y0 - border_width - 1), int(y1 + border_width + 2)):
        for x in range(int(x0 - border_width - 1), int(x1 + border_width + 2)):
            # compute distance to box
            dx = max(x0 + radius - x, 0, x - (x1 - radius))
            dy = max(y0 + radius - y, 0, y - (y1 - radius))
            dist = math.hypot(dx, dy)
            if fill:
                if dist <= radius - 0.5:
                    blend_pixel(x, y, r, g, b, alpha)
                elif dist <= radius + 0.5:
                    blend_pixel(x, y, r, g, b, alpha * (radius + 0.5 - dist))
            else:
                diff = abs(dist - radius)
                if diff <= border_width / 2.0 - 0.5:
                    blend_pixel(x, y, r, g, b, alpha)
                elif diff <= border_width / 2.0 + 0.5:
                    blend_pixel(x, y, r, g, b, alpha * (border_width / 2.0 + 0.5 - diff))

# 1. Background Base Gradient (#05070b -> #0c1424 -> #05070b)
for y in range(H):
    for x in range(W):
        nx = x / float(W)
        ny = y / float(H)
        d_center = math.hypot(nx - 0.5, ny - 0.44)
        r_val = int(5 + 10 * (1.0 - min(1.0, d_center * 1.3)))
        g_val = int(7 + 15 * (1.0 - min(1.0, d_center * 1.3)))
        b_val = int(12 + 25 * (1.0 - min(1.0, d_center * 1.3)))
        idx = (y * W + x) * 4
        px[idx] = r_val
        px[idx+1] = g_val
        px[idx+2] = b_val
        px[idx+3] = 255

# Subtle Cyber Grid
for gx in range(25, W, 50):
    for gy in range(0, H, 4):
        blend_pixel(gx, gy, 30, 41, 59, 0.2)
for gy in range(25, H, 50):
    for gx in range(0, W, 4):
        blend_pixel(gx, gy, 30, 41, 59, 0.2)

# Outer Rounded Bezel Frame (Squircle with gradient stroke)
draw_round_rect(16, 16, 468, 468, 88, 52, 211, 153, alpha=0.35, fill=False, border_width=3)
draw_round_rect(20, 20, 460, 460, 84, 16, 185, 129, alpha=0.20, fill=False, border_width=1.5)

# Center Pad Coordinates
center_x = 250
center_y = 215

# 2. Ambient Mint Glow
draw_glow(center_x, center_y, 160, 16, 185, 129, max_alpha=0.35)
draw_glow(center_x, center_y, 110, 52, 211, 153, max_alpha=0.45)

# 3. Main Mint Cartridge Shield (Rounded square 230x230, r=54)
pad_w = 230
pad_h = 230
pad_x = center_x - pad_w // 2
pad_y = center_y - pad_h // 2

# Draw gradient inside pad
for py in range(pad_y - 2, pad_y + pad_h + 3):
    for px_x in range(pad_x - 2, pad_x + pad_w + 3):
        dx = max(pad_x + 54 - px_x, 0, px_x - (pad_x + pad_w - 54))
        dy = max(pad_y + 54 - py, 0, py - (pad_y + pad_h - 54))
        dist = math.hypot(dx, dy)
        if dist <= 54.5:
            # gradient from top-left #34d399 to bottom-right #047857
            t_grad = ((px_x - pad_x) + (py - pad_y)) / float(pad_w + pad_h)
            gr_r = int(52 * (1 - t_grad) + 4 * t_grad)
            gr_g = int(211 * (1 - t_grad) + 120 * t_grad)
            gr_b = int(153 * (1 - t_grad) + 87 * t_grad)
            edge_alpha = 1.0 if dist <= 53.5 else (54.5 - dist)
            blend_pixel(px_x, py, gr_r, gr_g, gr_b, edge_alpha)

# Pad highlight inner border
draw_round_rect(pad_x + 2, pad_y + 2, pad_w - 4, pad_h - 4, 52, 167, 243, 208, alpha=0.45, fill=False, border_width=2)

# 4. Obsidian Arcade D-Pad
# Drop shadow
dpad_arm_w = 38
dpad_len = 126
sx = center_x
sy = center_y + 4
draw_round_rect(sx - dpad_arm_w//2, sy - dpad_len//2 + 3, dpad_arm_w, dpad_len, 12, 2, 4, 8, alpha=0.45, fill=True)
draw_round_rect(sx - dpad_len//2, sy - dpad_arm_w//2 + 3, dpad_len, dpad_arm_w, 12, 2, 4, 8, alpha=0.45, fill=True)

# D-Pad Body (#07090e)
draw_round_rect(center_x - dpad_arm_w//2, center_y - dpad_len//2, dpad_arm_w, dpad_len, 10, 7, 9, 14, alpha=1.0, fill=True)
draw_round_rect(center_x - dpad_len//2, center_y - dpad_arm_w//2, dpad_len, dpad_arm_w, 10, 7, 9, 14, alpha=1.0, fill=True)

# D-Pad Inner Edge highlights
draw_round_rect(center_x - dpad_arm_w//2 + 1, center_y - dpad_len//2 + 1, dpad_arm_w - 2, dpad_len - 2, 9, 30, 41, 59, alpha=0.4, fill=False, border_width=1)
draw_round_rect(center_x - dpad_len//2 + 1, center_y - dpad_arm_w//2 + 1, dpad_len - 2, dpad_arm_w - 2, 9, 30, 41, 59, alpha=0.4, fill=False, border_width=1)

# Center concave pivot jewel
draw_circle(center_x, center_y, 13, 10, 13, 20, alpha=1.0, fill=True)
draw_circle(center_x, center_y, 9, 4, 120, 87, alpha=1.0, fill=True)
draw_circle(center_x, center_y, 4, 52, 211, 153, alpha=1.0, fill=True)

# 5. Floating Action Buttons
# Ruby Button (Top-Right of Pad)
btn1_x = center_x + 72
btn1_y = center_y - 68
draw_glow(btn1_x, btn1_y, 22, 244, 63, 94, max_alpha=0.6)
draw_circle(btn1_x, btn1_y + 2, 16, 76, 5, 25, alpha=0.6, fill=True) # drop shadow
draw_circle(btn1_x, btn1_y, 16, 244, 63, 94, alpha=1.0, fill=True)
draw_circle(btn1_x - 3, btn1_y - 3, 14, 253, 164, 175, alpha=0.5, fill=False, width=1.5)
draw_circle(btn1_x - 4, btn1_y - 4, 4, 255, 255, 255, alpha=0.5, fill=True)

# Sky Blue Button (Further Right)
btn2_x = center_x + 94
btn2_y = center_y - 36
draw_glow(btn2_x, btn2_y, 18, 56, 189, 248, max_alpha=0.6)
draw_circle(btn2_x, btn2_y + 2, 13, 8, 47, 73, alpha=0.6, fill=True) # drop shadow
draw_circle(btn2_x, btn2_y, 13, 56, 189, 248, alpha=1.0, fill=True)
draw_circle(btn2_x - 2, btn2_y - 2, 11, 186, 230, 253, alpha=0.5, fill=False, width=1.2)
draw_circle(btn2_x - 3, btn2_y - 3, 3, 255, 255, 255, alpha=0.5, fill=True)

# 6. Typography rendering for "MINTY" and "GAMES"
# Geometric clean font matrix for "M I N T Y" (Height: 30px, Stroke: 5px)
def draw_caps_m(x, y, h=28, thick=5, r=255, g=255, b=255):
    # Left bar, right bar, diagonals
    w = 26
    for dy in range(h):
        for dx in range(thick):
            blend_pixel(x + dx, y + dy, r, g, b, 1.0)
            blend_pixel(x + w - thick + dx, y + dy, r, g, b, 1.0)
    for i in range(w // 2):
        t = i / float(w // 2)
        my = int(y + t * (h - 6))
        for t_off in range(thick):
            blend_pixel(x + i, my + t_off, r, g, b, 1.0)
            blend_pixel(x + w - 1 - i, my + t_off, r, g, b, 1.0)

def draw_caps_i(x, y, h=28, thick=5, r=255, g=255, b=255):
    for dy in range(h):
        for dx in range(thick):
            blend_pixel(x + dx, y + dy, r, g, b, 1.0)

def draw_caps_n(x, y, h=28, thick=5, r=255, g=255, b=255):
    w = 22
    for dy in range(h):
        for dx in range(thick):
            blend_pixel(x + dx, y + dy, r, g, b, 1.0)
            blend_pixel(x + w - thick + dx, y + dy, r, g, b, 1.0)
    for i in range(w):
        t = i / float(w)
        ny = int(y + t * (h - 2))
        for t_off in range(thick):
            blend_pixel(x + i, ny + t_off, r, g, b, 1.0)

def draw_caps_t(x, y, h=28, thick=5, r=255, g=255, b=255):
    w = 24
    for dx in range(w):
        for dy in range(thick):
            blend_pixel(x + dx, y + dy, r, g, b, 1.0)
    cx = x + w // 2 - thick // 2
    for dy in range(h):
        for dx in range(thick):
            blend_pixel(cx + dx, y + dy, r, g, b, 1.0)

def draw_caps_y(x, y, h=28, thick=5, r=255, g=255, b=255):
    w = 24
    mid_y = y + h // 2
    for i in range(w // 2 + 1):
        t = i / float(w // 2)
        yy = int(y + t * (h // 2))
        for to in range(thick):
            blend_pixel(x + i, yy + to, r, g, b, 1.0)
            blend_pixel(x + w - 1 - i, yy + to, r, g, b, 1.0)
    cx = x + w // 2 - thick // 2
    for dy in range(h // 2, h):
        for dx in range(thick):
            blend_pixel(cx + dx, y + dy, r, g, b, 1.0)

# Render "MINTY" (Centered at Y=385)
# Total width of MINTY = 26 + 14 + 5 + 14 + 22 + 14 + 24 + 14 + 24 = 157
start_x = 250 - 157 // 2
y_word = 385
draw_caps_m(start_x, y_word, 26, 5)
draw_caps_i(start_x + 40, y_word, 26, 5)
draw_caps_n(start_x + 58, y_word, 26, 5)
draw_caps_t(start_x + 94, y_word, 26, 5)
draw_caps_y(start_x + 130, y_word, 26, 5)

# Render "GAMES" in vibrant mint (#34d399, H=14, stroke=3)
def draw_mini_g(x, y, r=52, g=211, b=153):
    w, h, th = 13, 14, 2
    for dx in range(w):
        for to in range(th):
            blend_pixel(x + dx, y + to, r, g, b, 1.0)
            blend_pixel(x + dx, y + h - th + to, r, g, b, 1.0)
    for dy in range(h):
        for to in range(th):
            blend_pixel(x + to, y + dy, r, g, b, 1.0)
    for dy in range(h // 2, h):
        for to in range(th):
            blend_pixel(x + w - th + to, y + dy, r, g, b, 1.0)
    for dx in range(w // 2, w):
        for to in range(th):
            blend_pixel(x + dx, y + h // 2 + to, r, g, b, 1.0)

def draw_mini_a(x, y, r=52, g=211, b=153):
    w, h, th = 13, 14, 2
    for dx in range(w):
        for to in range(th):
            blend_pixel(x + dx, y + to, r, g, b, 1.0)
            blend_pixel(x + dx, y + h // 2 + to, r, g, b, 1.0)
    for dy in range(h):
        for to in range(th):
            blend_pixel(x + to, y + dy, r, g, b, 1.0)
            blend_pixel(x + w - th + to, y + dy, r, g, b, 1.0)

def draw_mini_m(x, y, r=52, g=211, b=153):
    w, h, th = 15, 14, 2
    for dy in range(h):
        for to in range(th):
            blend_pixel(x + to, y + dy, r, g, b, 1.0)
            blend_pixel(x + w - th + to, y + dy, r, g, b, 1.0)
            blend_pixel(x + w // 2 - th // 2 + to, y + dy // 2, r, g, b, 1.0)

def draw_mini_e(x, y, r=52, g=211, b=153):
    w, h, th = 12, 14, 2
    for dy in range(h):
        for to in range(th):
            blend_pixel(x + to, y + dy, r, g, b, 1.0)
    for dx in range(w):
        for to in range(th):
            blend_pixel(x + dx, y + to, r, g, b, 1.0)
            blend_pixel(x + dx, y + h // 2 + to, r, g, b, 1.0)
            blend_pixel(x + dx, y + h - th + to, r, g, b, 1.0)

def draw_mini_s(x, y, r=52, g=211, b=153):
    w, h, th = 12, 14, 2
    for dx in range(w):
        for to in range(th):
            blend_pixel(x + dx, y + to, r, g, b, 1.0)
            blend_pixel(x + dx, y + h // 2 + to, r, g, b, 1.0)
            blend_pixel(x + dx, y + h - th + to, r, g, b, 1.0)
    for dy in range(h // 2):
        for to in range(th):
            blend_pixel(x + to, y + dy, r, g, b, 1.0)
    for dy in range(h // 2, h):
        for to in range(th):
            blend_pixel(x + w - th + to, y + dy, r, g, b, 1.0)

# Render "GAMES" centered at Y=424
g_x = 250 - 105 // 2
y_games = 424
draw_mini_g(g_x, y_games)
draw_mini_a(g_x + 22, y_games)
draw_mini_m(g_x + 44, y_games)
draw_mini_e(g_x + 68, y_games)
draw_mini_s(g_x + 88, y_games)

# Save result
output_png = create_png(W, H, px)
with open('minty-games-logo-500x500.png', 'wb') as f:
    f.write(output_png)

print(f'Successfully generated minty-games-logo-500x500.png ({len(output_png)} bytes, {W}x{H})')
