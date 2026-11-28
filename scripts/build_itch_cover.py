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

def decode_png(filename):
    with open(filename, 'rb') as f:
        data = f.read()
    pos = 8
    idat = bytearray()
    while pos < len(data):
        length, chunk_type = struct.unpack('>I4s', data[pos:pos+8])
        pos += 8
        chunk_data = data[pos:pos+length]
        pos += length + 4
        if chunk_type == b'IHDR':
            width, height, depth, colortype = struct.unpack('>IIBB', chunk_data[:10])
        elif chunk_type == b'IDAT':
            idat.extend(chunk_data)
    decompressed = zlib.decompress(bytes(idat))
    bytes_per_pixel = 4 if colortype == 6 else 3
    stride = width * bytes_per_pixel
    pixels = bytearray(width * height * 4)
    raw_pos = 0
    prev_row = bytearray(stride)
    
    for y in range(height):
        filter_type = decompressed[raw_pos]
        raw_pos += 1
        current_row = bytearray(decompressed[raw_pos:raw_pos+stride])
        raw_pos += stride
        
        if filter_type == 1: # Sub
            for x in range(bytes_per_pixel, stride):
                current_row[x] = (current_row[x] + current_row[x - bytes_per_pixel]) & 0xFF
        elif filter_type == 2: # Up
            for x in range(stride):
                current_row[x] = (current_row[x] + prev_row[x]) & 0xFF
        elif filter_type == 3: # Average
            for x in range(stride):
                left = current_row[x - bytes_per_pixel] if x >= bytes_per_pixel else 0
                up = prev_row[x]
                current_row[x] = (current_row[x] + ((left + up) >> 1)) & 0xFF
        elif filter_type == 4: # Paeth
            for x in range(stride):
                left = current_row[x - bytes_per_pixel] if x >= bytes_per_pixel else 0
                up = prev_row[x]
                corner = prev_row[x - bytes_per_pixel] if x >= bytes_per_pixel else 0
                p = left + up - corner
                pa = abs(p - left)
                pb = abs(p - up)
                pc = abs(p - corner)
                pred = left if (pa <= pb and pa <= pc) else (up if pb <= pc else corner)
                current_row[x] = (current_row[x] + pred) & 0xFF
        
        for x in range(width):
            dst = (y * width + x) * 4
            src = x * bytes_per_pixel
            if bytes_per_pixel == 4:
                pixels[dst:dst+4] = current_row[src:src+4]
            else:
                pixels[dst:dst+3] = current_row[src:src+3]
                pixels[dst+3] = 255
        prev_row = current_row
        
    return width, height, pixels

# Start with decoded base from /tmp/orbit-630x500.png
W, H, px = decode_png('/tmp/orbit-630x500.png')

def blend_pixel(x, y, r, g, b, a_factor):
    if not (0 <= x < W and 0 <= y < H):
        return
    idx = (y * W + x) * 4
    br, bg, bb, ba = px[idx], px[idx+1], px[idx+2], px[idx+3]
    alpha = a_factor
    inv_a = 1.0 - alpha
    px[idx]   = int(r * alpha + br * inv_a)
    px[idx+1] = int(g * alpha + bg * inv_a)
    px[idx+2] = int(b * alpha + bb * inv_a)
    px[idx+3] = 255

def draw_circle(cx, cy, radius, r, g, b, alpha=1.0, filled=True, outline_width=1):
    rmin = int(math.floor(cy - radius - 2))
    rmax = int(math.ceil(cy + radius + 2))
    cmin = int(math.floor(cx - radius - 2))
    cmax = int(math.ceil(cx + radius + 2))
    
    for py in range(rmin, rmax + 1):
        for px_coord in range(cmin, cmax + 1):
            dist = math.hypot(px_coord - cx, py - cy)
            if filled:
                if dist <= radius:
                    a = alpha * min(1.0, max(0.0, radius - dist + 0.5))
                    blend_pixel(px_coord, py, r, g, b, a)
            else:
                diff = abs(dist - radius)
                if diff <= outline_width:
                    a = alpha * (1.0 - (diff / outline_width))
                    blend_pixel(px_coord, py, r, g, b, a)

def draw_glow(cx, cy, max_radius, r, g, b, max_alpha=0.4):
    rmin = max(0, int(cy - max_radius))
    rmax = min(H - 1, int(cy + max_radius))
    cmin = max(0, int(cx - max_radius))
    cmax = min(W - 1, int(cx + max_radius))
    for py in range(rmin, rmax + 1):
        for px_coord in range(cmin, cmax + 1):
            d = math.hypot(px_coord - cx, py - cy)
            if d < max_radius:
                factor = (1.0 - (d / max_radius)) ** 2
                blend_pixel(px_coord, py, r, g, b, max_alpha * factor)

# 1. Planet in upper-right quadrant
planet_cx = 480
planet_cy = 230
planet_radius = 42

# Atmospheric glow
draw_glow(planet_cx, planet_cy, 180, 56, 189, 248, max_alpha=0.35)
draw_glow(planet_cx, planet_cy, 100, 14, 165, 233, max_alpha=0.5)

# Concentric gravity distortion rings (dashed)
for r in [70, 110, 150]:
    for angle_deg in range(0, 360, 4):
        rad = math.radians(angle_deg)
        if (angle_deg // 8) % 2 == 0: # dash pattern
            x = int(planet_cx + r * math.cos(rad))
            y = int(planet_cy + r * math.sin(rad))
            blend_pixel(x, y, 56, 189, 248, 0.45)

# Draw Sphere with 3D spherical shading
for py in range(planet_cy - planet_radius, planet_cy + planet_radius + 1):
    for px_coord in range(planet_cx - planet_radius, planet_cx + planet_radius + 1):
        d = math.hypot(px_coord - planet_cx, py - planet_cy)
        if d <= planet_radius:
            # Sphere normal
            nx = (px_coord - planet_cx) / planet_radius
            ny = (py - planet_cy) / planet_radius
            nz = math.sqrt(max(0.0, 1.0 - nx*nx - ny*ny))
            # Light from upper-left (-0.5, -0.6, 0.6)
            lx, ly, lz = -0.4, -0.5, 0.77
            diffuse = max(0.05, nx * lx + ny * ly + nz * lz)
            specular = (max(0.0, nx * lx + ny * ly + nz * lz)) ** 8
            
            pr = int(min(255, (14 + 180 * diffuse + 80 * specular)))
            pg = int(min(255, (40 + 200 * diffuse + 90 * specular)))
            pb = int(min(255, (75 + 248 * diffuse + 90 * specular)))
            blend_pixel(px_coord, py, pr, pg, pb, 1.0)

# Secondary Moon / Gravitational body
moon_cx = 560
moon_cy = 350
moon_radius = 16
draw_glow(moon_cx, moon_cy, 50, 244, 114, 182, max_alpha=0.4)
draw_circle(moon_cx, moon_cy, moon_radius, 244, 114, 182, alpha=1.0)

# 2. Emerald Goal Portal (Upper right)
portal_cx = 530
portal_cy = 100
portal_radius = 24
draw_glow(portal_cx, portal_cy, 80, 16, 185, 129, max_alpha=0.6)

# Outer rotating pulse ring
for angle_deg in range(0, 360, 3):
    rad = math.radians(angle_deg)
    if (angle_deg // 12) % 2 == 0:
        x = int(portal_cx + portal_radius * math.cos(rad))
        y = int(portal_cy + portal_radius * math.sin(rad))
        blend_pixel(x, y, 52, 211, 153, 0.95)
        blend_pixel(x+1, y, 52, 211, 153, 0.8)

# Inner portal core
draw_circle(portal_cx, portal_cy, 9, 16, 185, 129, alpha=0.9)
draw_circle(portal_cx, portal_cy, 4, 255, 255, 255, alpha=1.0)

# 3. Slingshot Trajectory Arc (Cubic Bezier curve around the gravity well into portal)
# P0 = (280, 360), P1 = (380, 380), P2 = (420, 140), P3 = (portal_cx, portal_cy)
p0 = (290, 380)
p1 = (380, 420)
p2 = (430, 130)
p3 = (portal_cx, portal_cy)

for step in range(200):
    t = step / 199.0
    u = 1.0 - t
    bx = (u**3)*p0[0] + 3*(u**2)*t*p1[0] + 3*u*(t**2)*p2[0] + (t**3)*p3[0]
    by = (u**3)*p0[1] + 3*(u**2)*t*p1[1] + 3*u*(t**2)*p2[1] + (t**3)*p3[1]
    
    # Dashed line
    if (step // 6) % 2 == 0:
        for dx in range(-1, 2):
            for dy in range(-1, 2):
                blend_pixel(int(bx) + dx, int(by) + dy, 56, 189, 248, 0.9)

# Trajectory glowing velocity beads
for t_val in [0.15, 0.35, 0.55, 0.75, 0.90]:
    u = 1.0 - t_val
    bx = (u**3)*p0[0] + 3*(u**2)*t_val*p1[0] + 3*u*(t_val**2)*p2[0] + (t_val**3)*p3[0]
    by = (u**3)*p0[1] + 3*(u**2)*t_val*p1[1] + 3*u*(t_val**2)*p2[1] + (t_val**3)*p3[1]
    draw_circle(bx, by, 3, 255, 255, 255, alpha=1.0)
    draw_glow(bx, by, 12, 125, 211, 252, max_alpha=0.8)

# Space Probe Vessel at launch point (P0)
probe_x, probe_y = p0
# Draw diamond probe
for dy in range(-8, 9):
    span = 8 - abs(dy)
    for dx in range(-span, span + 1):
        blend_pixel(probe_x + dx, probe_y + dy, 255, 255, 255, 1.0)
# Probe thrust glow
draw_glow(probe_x - 10, probe_y + 4, 18, 244, 63, 94, max_alpha=0.7)

# 4. Outer Glowing Neon Frame Border
for x in range(W):
    blend_pixel(x, 0, 56, 189, 248, 0.4)
    blend_pixel(x, H - 1, 56, 189, 248, 0.4)
for y in range(H):
    blend_pixel(0, y, 56, 189, 248, 0.4)
    blend_pixel(W - 1, y, 56, 189, 248, 0.4)

# Save result
output_png = create_png(W, H, px)
with open('orbitdrop-cover-630x500.png', 'wb') as f:
    f.write(output_png)

print(f'Successfully generated orbitdrop-cover-630x500.png ({len(output_png)} bytes, {W}x{H})')
