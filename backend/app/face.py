"""MOCK record photos. The sandbox has no photos, so each person gets an original drawn face, always the same for the
same person. It stands in for the MOI photo: printed on the demo ID card and shown to an approved institution, so staff
can check that the person in front of them is the person on record. Not real biometrics.
"""
import base64
import hashlib


def svg(person_id: str, gender: str | None) -> str:
    h = hashlib.sha256(f"face:{person_id}".encode()).digest()
    pick = lambda i, options: options[h[i] % len(options)]
    female = str(gender or "").upper().startswith("F")
    skin = pick(0, ("#f2c9a4", "#e6b189", "#d79b72", "#c2855c", "#efbd95"))
    hair = pick(1, ("#1d1a19", "#2b1f1a", "#40291d", "#17151d"))
    shirt = pick(2, ("#5b8def", "#e0795a", "#4fa37a", "#9a78d0", "#d9a21f", "#4c6272", "#c65b7c"))
    bg = pick(3, ("#dbe9fb", "#fbe7d9", "#def1e4", "#ece3fa", "#fbf0cd"))
    rx, ry = pick(4, (37, 40, 43)), pick(5, (46, 49, 52))
    eye, brow = pick(6, (3.2, 4, 4.8)), pick(7, (-3, 0, 3))
    mouth = pick(8, ("M86 140q14 11 28 0", "M88 142h24", "M86 139q14 17 28 0z", "M89 143q11 5 22-3"))
    back = front = ""
    if female:
        style = h[9] % 3
        back = (f'<path d="M45 110q-8-78 55-80t55 80v62h-30l-25-30-25 30H45z" fill="{hair}"/>' if style == 0 else
                f'<path d="M50 118q-10-86 50-88t50 88q-18 16-30 6h-40q-12 10-30-6z" fill="{hair}"/>' if style == 1 else
                f'<circle cx="100" cy="42" r="24" fill="{hair}"/>')
        front = f'<path d="M{100-rx} 100q2-48 {rx}-48t{rx} 48q-18-6-{rx}-30q-14 22-{rx} 30z" fill="{hair}"/>'
    else:
        style = h[9] % 3
        front = (f'<path d="M{100-rx} 100q-4-52 {rx}-54t{rx} 54q-8-26-16-28q-24 10-52-2q-8 8-8 30z" fill="{hair}"/>' if style == 0 else
                 f'<path d="M{100-rx+1} 92q2-44 {rx-1}-45t{rx-1} 45q-{rx}-18-{2*rx-2} 0z" fill="{hair}"/>' if style == 1 else
                 f'<path d="M{100-rx} 98q-6-40 24-52q40-14 52 14q10 16 0 40q-4-26-16-32q-12 20-52 14q-6 6-8 16z" fill="{hair}"/>')
    glasses = (f'<g fill="none" stroke="#2a2a33" stroke-width="2.4"><circle cx="83" cy="108" r="11"/><circle cx="117" cy="108" r="11"/><path d="M94 108h12"/></g>'
               if h[10] % 4 == 0 else "")
    eyes = f'<g fill="#1d1a19"><circle cx="83" cy="108" r="{eye}"/><circle cx="117" cy="108" r="{eye}"/></g>'
    brows = f'<g stroke="{hair}" stroke-width="3.4" stroke-linecap="round" fill="none"><path d="M74 {95+brow}l17 {-brow}"/><path d="M109 {95}l17 {brow}"/></g>'
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 240"><rect width="200" height="240" fill="{bg}"/>{back}'
            f'<path d="M28 240q4-56 72-56t72 56z" fill="{shirt}"/><path d="M86 150h28v36q-14 14-28 0z" fill="{skin}"/>'
            f'<ellipse cx="100" cy="108" rx="{rx}" ry="{ry}" fill="{skin}"/>{front}{brows}{eyes}{glasses}'
            f'<path d="M100 114l-5 17h9" fill="none" stroke="#00000033" stroke-width="3" stroke-linecap="round"/>'
            f'<path d="{mouth}" fill="none" stroke="#8a3b35" stroke-width="3.4" stroke-linecap="round"/></svg>')


def data_uri(person_id: str, gender: str | None) -> str:
    return "data:image/svg+xml;base64," + base64.b64encode(svg(person_id, gender).encode()).decode()
