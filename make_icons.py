from PIL import Image

def process_and_resize():
    orig_path = "/Users/nikunjgoyal/.gemini/antigravity/brain/7eacf6c4-ef3d-421b-8ceb-1fb4c1e8bea3/lightreader_icon_1779118504984.png"
    img = Image.open(orig_path).convert("RGBA")
    
    # Process pixels
    datas = img.getdata()
    new_data = []
    
    for item in datas:
        r, g, b, a = item
        # If it's grey (not too bright, not too dark, and mostly neutral)
        if 80 < r < 180 and 80 < g < 180 and 80 < b < 180:
            if abs(r - g) < 20 and abs(r - b) < 20:
                new_data.append((255, 255, 255, 0)) # Transparent
                continue
        
        # Make sure pure white is kept white, pure black kept black
        if r > 200 and g > 200 and b > 200:
            new_data.append((255, 255, 255, 255))
        elif r < 50 and g < 50 and b < 50:
            new_data.append((0, 0, 0, 255))
        else:
            new_data.append((255, 255, 255, 0)) # Clear any anti-aliased border junk if it's neither black nor white nor grey

    img.putdata(new_data)
    
    sizes = [16, 32, 48, 128]
    for size in sizes:
        resized = img.resize((size, size), Image.Resampling.LANCZOS)
        resized.save(f"icons/icon{size}.png", "PNG")
        print(f"Saved icons/icon{size}.png")

process_and_resize()
