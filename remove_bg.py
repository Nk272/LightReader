import sys
try:
    from PIL import Image
except ImportError:
    import subprocess
    subprocess.check_call([sys.executable, "-m", "pip", "install", "Pillow"])
    from PIL import Image

def remove_background(input_path, output_path):
    img = Image.open(input_path).convert("RGBA")
    datas = img.getdata()

    # Get the background color from the top-left corner
    bg_color = datas[0]
    bg_r, bg_g, bg_b = bg_color[:3]

    new_data = []
    # Tolerance for background color matching
    tolerance = 20

    for item in datas:
        r, g, b, a = item
        # If the pixel is close to the background color, make it transparent
        if abs(r - bg_r) < tolerance and abs(g - bg_g) < tolerance and abs(b - bg_b) < tolerance:
            new_data.append((255, 255, 255, 0))
        else:
            new_data.append(item)

    img.putdata(new_data)
    img.save(output_path, "PNG")
    print(f"Processed {input_path}")

sizes = [16, 32, 48, 128]
for size in sizes:
    remove_background(f"icons/icon{size}.png", f"icons/icon{size}.png")

