from PIL import Image

def process_and_resize():
    orig_path = "/Users/nikunjgoyal/.gemini/antigravity/brain/7eacf6c4-ef3d-421b-8ceb-1fb4c1e8bea3/lightreader_icon_1779118504984.png"
    img = Image.open(orig_path).convert("RGBA")
    
    datas = img.getdata()
    new_data = []
    
    # The background is approximately (126, 126, 126)
    for item in datas:
        r, g, b, a = item
        
        # Only remove the specific grey background color (with a small tolerance for compression artifacts)
        if 115 < r < 135 and 115 < g < 135 and 115 < b < 135 and abs(r - g) < 8 and abs(g - b) < 8:
            new_data.append((255, 255, 255, 0)) # Make it transparent
        else:
            new_data.append(item) # Keep EXACTLY the original pixel (preserves white, black, and anti-aliasing)

    img.putdata(new_data)
    
    sizes = [16, 32, 48, 128]
    for size in sizes:
        resized = img.resize((size, size), Image.Resampling.LANCZOS)
        resized.save(f"icons/icon{size}.png", "PNG")
        print(f"Saved icons/icon{size}.png safely")

process_and_resize()
