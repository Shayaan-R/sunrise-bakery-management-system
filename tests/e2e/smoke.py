from playwright.sync_api import sync_playwright
B="http://localhost:3000"; bad=[]
with sync_playwright() as p:
    br=p.chromium.launch(); page=br.new_page()
    errs=[]; page.on("pageerror", lambda e: errs.append(str(e)))
    for u in ["admin","manager","baker","sales","inventory","customer"]:
        page.context.clear_cookies(); page.goto(B+"/login"); page.fill("input[name=username]",u); page.fill("input[name=password]","Bakery@123"); page.click("button[type=submit]"); page.wait_for_load_state("networkidle")
        links=set(page.eval_on_selector_all("aside a, header nav a", "els=>els.map(e=>e.getAttribute('href'))"))
        detail=set()
        for l in links:
            r=page.goto(B+l); page.wait_for_load_state("networkidle")
            if r.status!=200: bad.append((u,l,r.status))
            for h in page.eval_on_selector_all("main table a", "els=>els.map(e=>e.getAttribute('href'))")[:3]: detail.add(h)
        for h in detail:
            r=page.goto(B+h); page.wait_for_load_state("networkidle")
            if r.status!=200: bad.append((u,h,r.status))
        print(u, len(links), "nav pages,", len(detail), "detail pages")
    print("bad:", bad, "page errors:", errs[:3])
    br.close()
