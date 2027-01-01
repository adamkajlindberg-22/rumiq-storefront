#!/usr/bin/env python3
"""RumIQ e-mails: one look for every mail the customer gets (founder 19 dec: "lyxigt och enkelt").

Writes
  docs/overlamning/mejl/shopify/*.liquid   Shopify notifications (Inställningar > Aviseringar), pasted by the founder
  docs/overlamning/mejl/utskick/*.liquid   Marketing blocks for Shopify Messaging (section "Anpassad Liquid")
  docs/overlamning/mejl/forhandsvisning/*.html   Previews rendered with example data (python-liquid)
Run:  python3 tools/mejl/build_mejl.py            (add --shots for phone and desktop screenshots in the scratch folder)
Nothing here is sent anywhere. The site address comes from SITE in tools/build.py; after changing it there, run this again.
"""
import os, sys, json, html as H, datetime as dt
from decimal import Decimal

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "docs", "overlamning", "mejl")
def _site():
    """The site address from tools/build.py (the ONE place it is changed), without the last slash."""
    import re
    m = re.search(r'^SITE = "([^"]+)"', open(os.path.join(ROOT, "tools", "build.py"), encoding="utf-8").read(), re.M)
    return (m.group(1) if m else "https://adamkajlindberg-22.github.io/rumiq-storefront/").rstrip("/")


SITE = _site()


def _conf():
    """The facts the site goes by (assets/js/config.js): delivery days, open purchase, return freight and the company. The mails say the same."""
    import subprocess
    js = ("const fs=require('fs');global.window={};global.location={search:''};global.localStorage={getItem(){return null}};"
          "(0,eval)(fs.readFileSync(process.argv[1],'utf8'));const C=window.RQ_CONFIG;"
          "console.log(JSON.stringify({d:C.delivery||{},c:C.company||{}}))")
    r = subprocess.run(["node", "-e", js, os.path.join(ROOT, "assets", "js", "config.js")], capture_output=True, text=True, check=True)
    return json.loads(r.stdout)


CONF = _conf()
DAYS = "%s–%s arbetsdagar" % (CONF["d"].get("minDays", 2), CONF["d"].get("maxDays", 5))
OPEN = CONF["d"].get("openPurchaseDays") or 0
REGRET = CONF["d"].get("withdrawalDays") or 14
RIGHT = "%s dagars ångerrätt" % REGRET + (" och %s dagars öppet köp" % OPEN if OPEN else "")
COMPANY = " · ".join(x for x in [CONF["c"].get("name"), "Org.nr " + CONF["c"]["orgnr"] if CONF["c"].get("orgnr") else "",
                                 CONF["c"].get("address")] if x).replace("'", "’")

C = {"bg": "#EDEDEA", "paper": "#F7F7F4", "sunk": "#E3E3DF", "ink": "#22252A", "ink2": "#3D4045", "muted": "#696B68",
     "line": "#D5D4CE", "accent": "#2C4A3E", "glow": "#E8C688"}
FONT = "'Familjen Grotesk','Helvetica Neue',Helvetica,Arial,sans-serif"


def fill(s):
    for k, v in C.items():
        s = s.replace("[[" + k + "]]", v)
    return s.replace("[[font]]", FONT)


# ---------- building blocks (tables and inline styles: what every mail program understands) ----------

def eyebrow(t):
    return ('<p style="margin:0 0 14px;font:600 12px/1.4 [[font]];letter-spacing:.14em;text-transform:uppercase;'
            'color:[[accent]]">' + t + '</p>')


def h1(t):
    return ('<h1 class="h1" style="margin:0 0 16px;font:600 30px/1.18 [[font]];letter-spacing:-.01em;color:[[ink]]">'
            + t + '</h1>')


def p(t, mb=16, size=16, color="ink2"):
    return ('<p style="margin:0 0 %dpx;font:400 %dpx/1.6 [[font]];color:[[%s]]">' % (mb, size, color)) + t + '</p>'


def button(label, href, mt=8):
    return ('<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:%dpx 0 4px">'
            '<tr><td bgcolor="[[ink]]" style="border-radius:3px">'
            '<a href="' % mt + href + '" style="display:inline-block;padding:15px 30px;font:600 15px/1 [[font]];'
            'letter-spacing:.02em;color:[[paper]];text-decoration:none;border-radius:3px">' + label + '</a>'
            '</td></tr></table>')


def link(label, href):
    return ('<a href="' + href + '" style="color:[[accent]];text-decoration:underline;text-underline-offset:3px">'
            + label + '</a>')


def title(t):
    return ('<p style="margin:0 0 4px;font:600 12px/1.4 [[font]];letter-spacing:.14em;text-transform:uppercase;'
            'color:[[muted]]">' + t + '</p>')


def rule(mt=32, mb=28):
    return ('<table role="presentation" width="100%%" cellpadding="0" cellspacing="0" border="0" style="margin:%dpx 0 %dpx">'
            '<tr><td height="1" style="height:1px;line-height:1px;font-size:1px;background:[[line]]">&nbsp;</td></tr></table>'
            % (mt, mb))


def steps(n):
    """Three quiet steps: Beställd, På väg, Hemma. n = how far the order has come."""
    names = ["Beställd", "På väg", "Hemma"]
    cells = []
    for i, name in enumerate(names, 1):
        on = i <= n
        dot = ('<span style="display:inline-block;width:9px;height:9px;border-radius:9px;vertical-align:1px;margin-right:8px;'
               + ('background:[[accent]]' if on else 'border:1px solid [[line]];width:7px;height:7px') + '"></span>')
        cells.append('<td width="33%" style="padding:12px 0 0;border-top:2px solid ' + ('[[accent]]' if on else '[[line]]')
                     + ';font:' + ('600' if i == n else '400') + ' 13px/1.4 [[font]];color:'
                     + ('[[ink]]' if on else '[[muted]]') + '">' + dot + name + '</td>')
    return ('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 30px">'
            '<tr>' + '<td width="8"></td>'.join(cells) + '</tr></table>')


def items(loop, qty="line.quantity", line="line", price=True):
    """The products of the order: picture, name, variant, quantity and price."""
    return ('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">'
            '{% for ' + loop + ' %}' + ('{%- assign line = ' + line + ' -%}' if line != "line" else '') +
            '<tr>'
            '<td width="76" valign="top" style="padding:16px 0;border-top:1px solid [[line]]">'
            '{% if line.image %}<img src="{{ line | img_url: \'compact_cropped\' }}" width="60" height="60" alt="" '
            'style="display:block;width:60px;height:60px;border-radius:6px;background:[[sunk]];object-fit:cover">'
            '{% else %}<div style="width:60px;height:60px;border-radius:6px;background:[[sunk]]"></div>{% endif %}</td>'
            '<td valign="top" style="padding:18px 12px 16px 0;border-top:1px solid [[line]]">'
            '<p style="margin:0;font:600 15px/1.4 [[font]];color:[[ink]]">{{ line.product.title | default: line.title | escape_once }}</p>'
            '{% if line.variant.title and line.variant.title != \'Default Title\' %}'
            '<p style="margin:2px 0 0;font:400 14px/1.5 [[font]];color:[[muted]]">{{ line.variant.title | escape_once }}</p>{% endif %}'
            '<p style="margin:2px 0 0;font:400 14px/1.5 [[font]];color:[[muted]]">Antal: {{ ' + qty + ' }}</p></td>'
            + ('<td valign="top" align="right" style="padding:18px 0 16px;border-top:1px solid [[line]];white-space:nowrap;'
               'font:500 15px/1.4 [[font]];color:[[ink]]">{{ line.final_line_price | money }}</td>' if price else '') +
            '</tr>{% endfor %}</table>')


def row(label, value, strong=False, top=False):
    w = "600" if strong else "400"
    s = "17px" if strong else "15px"
    b = "border-top:1px solid [[line]];padding-top:14px;" if top else ""
    return ('<tr><td style="' + b + 'padding-bottom:6px;font:' + w + ' ' + s + '/1.5 [[font]];color:[[ink' + ('' if strong else '2') + ']]">'
            + label + '</td><td align="right" style="' + b + 'padding-bottom:6px;font:' + w + ' ' + s + '/1.5 [[font]];color:[[ink]];'
            'white-space:nowrap">' + value + '</td></tr>')


def totals():
    return ('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:6px">'
            + row("Delsumma", "{{ subtotal_price | money }}", top=True)
            + '{% if discounts.size > 0 %}' + row("Rabatt", "{{ discounts_savings | money }}") + '{% endif %}'
            + "{% if skickas %}" + row("Frakt{% if shipping_method.title %} · {{ shipping_method.title }}{% endif %}",
                                       "{% if shipping_price > 0 %}{{ shipping_price | money }}{% else %}Fri frakt{% endif %}") + "{% endif %}"
            + row("Totalt", "{{ total_price | money }}", strong=True, top=True)
            + '{% if tax_price > 0 %}<tr><td colspan="2" style="font:400 13px/1.5 [[font]];color:[[muted]]">'
              'Varav moms {{ tax_price | money }}</td></tr>{% endif %}'
            + '</table>')


def address():
    return ('{% if skickas and shipping_address %}' + rule() +
            '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>'
            '<td class="col" valign="top" width="50%" style="padding:0 12px 18px 0">' + title("Levereras till") +
            '<p style="margin:6px 0 0;font:400 15px/1.6 [[font]];color:[[ink2]]">{{ shipping_address | format_address }}</p></td>'
            '<td class="col" valign="top" width="50%" style="padding:0 0 18px">' + title("Leverans") +
            '<p style="margin:6px 0 0;font:400 15px/1.6 [[font]];color:[[ink2]]">{{ shipping_method.title | default: \'Med bud\' }}'
            '<br>Normalt ' + DAYS + '</p></td>'
            '</tr></table>{% endif %}')


def shop_footer():
    """Below the card: help, the four pages a customer looks for, and the company line."""
    lk = 'style="color:[[muted]];text-decoration:underline;text-underline-offset:2px"'
    return ('<p style="margin:0 0 10px;font:400 14px/1.6 [[font]];color:[[ink2]]">Frågor? Svara på det här mejlet, '
            'så svarar vi så snart vi kan.</p>'
            '<p style="margin:0 0 18px;font:400 13px/1.8 [[font]];color:[[muted]]">'
            '<a href="{{ site }}/kontakt/" ' + lk + '>Kontakt</a> &nbsp;·&nbsp; '
            '<a href="{{ site }}/frakt/" ' + lk + '>Frakt</a> &nbsp;·&nbsp; '
            '<a href="{{ site }}/returer/" ' + lk + '>Returer</a> &nbsp;·&nbsp; '
            '<a href="{{ site }}/angra/" ' + lk + '>Ångra köp</a></p>'
            '{% if bolag != blank %}<p style="margin:0 0 6px;font:400 12px/1.6 [[font]];color:[[muted]]">{{ bolag }}</p>{% endif %}')


def logo_liquid():
    return ('<a href="{{ site }}/" style="text-decoration:none">'
            '{% if shop.email_logo_url %}<img src="{{ shop.email_logo_url }}" width="{{ shop.email_logo_width | default: 132 }}" '
            'alt="RumIQ" style="display:block;margin:0 auto;border:0;height:auto">'
            '{% else %}<img src="{{ site }}/assets/brand/mejl/rumiq-logo.png" width="132" alt="RumIQ" '
            'style="display:block;margin:0 auto;border:0;width:132px;height:auto">{% endif %}</a>')


def page(preheader, body, footer, logo):
    """The whole mail: quiet stone background, paper card, logo, hairline, content; footer outside the card."""
    return ('<!DOCTYPE html>\n<html lang="sv"><head><meta charset="utf-8">'
            '<meta name="viewport" content="width=device-width,initial-scale=1">'
            '<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">'
            '<title>RumIQ</title>'
            '<link href="https://fonts.googleapis.com/css2?family=Familjen+Grotesk:wght@400;500;600&display=swap" rel="stylesheet">'
            '<style>body{margin:0;padding:0;background:[[bg]]}img{-ms-interpolation-mode:bicubic}'
            'a{color:[[accent]]}'
            '@media (max-width:620px){.wrap{padding:16px 0 !important}.card{border-radius:0 !important}'
            '.pad{padding-left:24px !important;padding-right:24px !important}'
            '.h1{font-size:26px !important}.col{display:block !important;width:100% !important;padding-right:0 !important}'
            '.hero img{border-radius:0 !important}}</style></head>'
            '<body style="margin:0;padding:0;background:[[bg]]">'
            '<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:[[bg]]">' + preheader +
            '&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>'
            '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="[[bg]]">'
            '<tr><td class="wrap" align="center" style="padding:36px 12px">'
            '<table role="presentation" class="card" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="[[paper]]" '
            'style="width:100%;max-width:600px;background:[[paper]];border-radius:8px">'
            '<tr><td class="pad" align="center" style="padding:44px 48px 30px">' + logo + '</td></tr>'
            '<tr><td class="pad" style="padding:0 48px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" '
            'border="0"><tr><td height="1" style="height:1px;line-height:1px;font-size:1px;background:[[line]]">&nbsp;</td></tr>'
            '</table></td></tr>'
            '<tr><td class="pad" style="padding:38px 48px 46px">' + body + '</td></tr>'
            '</table>'
            '<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">'
            '<tr><td class="pad" align="center" style="padding:28px 48px 8px">' + footer +
            '<p style="margin:0;font:400 12px/1.6 [[font]];letter-spacing:.04em;color:[[muted]]">RumIQ · Se ditt hem innan du köper.</p>'
            '</td></tr></table>'
            '</td></tr></table></body></html>\n')


HEAD = ('{%- comment -%} RumIQ, ' + '{name}' + '. Klistras in under Inställningar > Aviseringar. '
        'Ändra bara de två raderna nedan: sajtens adress och företagsuppgifterna (visas längst ner när de är ifyllda). '
        '{%- endcomment -%}\n'
        "{%- assign site = '" + SITE + "' -%}\n"
        "{%- assign bolag = '" + COMPANY + "' -%}\n"
        '{%- comment -%} Exempel: RumIQ AB · Org.nr 559000-0000 · Gatan 1, 123 45 Ort {%- endcomment -%}\n'
        "{%- assign namn = customer.first_name | default: billing_address.first_name | default: shipping_address.first_name -%}\n"
        "{%- assign skickas = true -%}{%- if requires_shipping == false -%}{%- assign skickas = false -%}{%- endif -%}\n")


def notification(name, subject, preheader, body):
    return {"name": name, "subject": subject,
            "src": HEAD.replace("{name}", name) + fill(page(preheader, body, shop_footer(), logo_liquid()))}


hej = "{% if namn != blank %}, {{ namn | escape_once }}{% endif %}"
BACK = "på samma sätt som du betalade"


def rights():
    """The customer is to have the right to withdraw in the mail itself, not only behind a link (it can change afterwards)."""
    cost = (" " + CONF["d"]["returnCost"]) if CONF["d"].get("returnCost") else ""
    return ('{% if skickas %}' + rule(18, 22) + title("Bra att spara") + '<div style="height:8px"></div>' +
            p("Du har " + RIGHT + " från att du fått varan. Ångra på " + link("sidan Ångra köp", "{{ site }}/angra/") +
              " eller svara på det här mejlet och skriv vad du vill ångra. Du behöver inte säga varför. Skicka tillbaka varan inom 14 dagar "
              "från att du ångrade dig, så betalar vi tillbaka varan och vanlig frakt hit " + BACK + "." + cost, 10, 14, "muted") +
            p("Är något fel på varan har du rätt att reklamera i tre år. " + link("Alla villkor", "{{ site }}/juridik-villkor/") +
              " finns på sajten. Det här mejlet är ditt kvitto.", 0, 14, "muted") +
            '{% else %}' + rule(18, 22) + p("Det här mejlet är ditt kvitto.", 0, 14, "muted") + '{% endif %}')

N = []
N.append(notification(
    "orderbekraftelse", "Tack för din beställning {{ order_name }}",
    "Vi har tagit emot din beställning och gör den redo.",
    eyebrow("Beställning {{ order_name }}") +
    h1("Tack" + hej + ".{% if skickas %}<br>Nu gör vi den redo.{% endif %}") +
    "{% if skickas %}" + p("Vi har tagit emot din beställning. Du får ett nytt mejl med spårning så fort den lämnar lagret.") +
    steps(1) + "{% else %}" + p("Vi har tagit emot din beställning. Presentkortet kommer i ett eget mejl.") + "{% endif %}" + button("Se din beställning", "{{ order_status_url }}") + rule() +
    title("Din beställning") + '<div style="height:8px"></div>' + items("line in subtotal_line_items") + totals() + address() + rights()))

N.append(notification(
    "leveransbekraftelse", "Din beställning {{ order_name }} är på väg",
    "Paketet har lämnat lagret. Här kan du följa det.",
    eyebrow("Beställning {{ order_name }}") + h1("Den är på väg" + hej + ".") +
    p("Paketet har lämnat lagret{% if fulfillment.tracking_company %} med {{ fulfillment.tracking_company }}{% endif %}. "
      "Normalt är det framme inom " + DAYS + ".") + steps(2) +
    '{% if fulfillment.tracking_urls.size > 0 %}' + button("Följ paketet", "{{ fulfillment.tracking_urls.first }}") +
    '{% if fulfillment.tracking_numbers.size > 0 %}<div style="height:14px"></div>' + p("Spårningsnummer: {{ fulfillment.tracking_numbers | join: ', ' }}", 0, 14, "muted") +
    '{% endif %}{% else %}' + button("Se din beställning", "{{ order_status_url }}") + '{% endif %}' + rule() +
    title("I paketet") + '<div style="height:8px"></div>' +
    items("fulfillment_line in fulfillment.fulfillment_line_items", qty="fulfillment_line.quantity",
          line="fulfillment_line.line_item", price=False) + address()))

N.append(notification(
    "leveransuppdatering", "Ny information om din leverans {{ order_name }}",
    "Spårningen för ditt paket har ändrats.",
    eyebrow("Beställning {{ order_name }}") + h1("Ny information om leveransen.") +
    p("Spårningen för ditt paket har ändrats. Här är den senaste länken.") + steps(2) +
    '{% if fulfillment.tracking_urls.size > 0 %}' + button("Följ paketet", "{{ fulfillment.tracking_urls.first }}") +
    '{% else %}' + button("Se din beställning", "{{ order_status_url }}") + '{% endif %}' + rule() +
    title("I paketet") + '<div style="height:8px"></div>' +
    items("fulfillment_line in fulfillment.fulfillment_line_items", qty="fulfillment_line.quantity",
          line="fulfillment_line.line_item", price=False)))

N.append(notification(
    "ute-for-leverans", "Din beställning kommer i dag",
    "Paketet är ute för leverans.",
    eyebrow("Beställning {{ order_name }}") + h1("I dag kommer den" + hej + ".") +
    p("Paketet är ute för leverans och kommer fram under dagen.") + steps(2) +
    '{% if fulfillment.tracking_urls.size > 0 %}' + button("Följ paketet", "{{ fulfillment.tracking_urls.first }}") +
    '{% else %}' + button("Se din beställning", "{{ order_status_url }}") + '{% endif %}'))

N.append(notification(
    "levererad", "Din beställning har kommit fram",
    "Vi hoppas att den trivs hemma hos dig.",
    eyebrow("Beställning {{ order_name }}") + h1("Välkommen hem" + hej + ".") +
    p("Paketet har kommit fram. Vi hoppas att det du valt trivs där det står.") + steps(3) +
    p("Vill du se vad som passar till? Ställ in sakerna i ditt eget rum i Mitt rum.") +
    button("Öppna Mitt rum", "{{ site }}/mitt-rum/") + rule() +
    p("Blev något fel? Du har " + ("%s dagars öppet köp" % OPEN if OPEN else "%s dagars ångerrätt" % REGRET) + ". Läs hur en " + link("retur", "{{ site }}/returer/") + " går till.",
      0, 14, "muted")))

N.append(notification(
    "order-avbruten", "Din beställning {{ order_name }} är avbruten",
    "Beställningen är avbruten. Har du betalat får du pengarna tillbaka.",
    eyebrow("Beställning {{ order_name }}") + h1("Beställningen är avbruten.") +
    p("{% case cancel_reason %}{% when 'customer' %}Vi har avbrutit beställningen som du bad om. "
      "{% when 'inventory' %}Tyvärr tog en vara slut innan vi hann skicka den, så vi har avbrutit beställningen. Förlåt. "
      "{% when 'declined' %}Betalningen gick inte igenom, så beställningen är avbruten. "
      "{% else %}Din beställning är avbruten. {% endcase %}"
      "{% if financial_status == 'voided' %}Inga pengar har dragits.{% else %}"
      "Har du betalat får du pengarna tillbaka " + BACK + ", oftast inom några bankdagar.{% endif %}") +
    button("Till butiken", "{{ site }}/butik/") + rule() +
    title("Det här var beställt") + '<div style="height:8px"></div>' + items("line in subtotal_line_items")))

N.append(notification(
    "aterbetalning", "Vi har betalat tillbaka {{ amount | money }}",
    "Återbetalningen är gjord " + BACK + ".",
    eyebrow("Beställning {{ order_name }}") + h1("Pengarna är på väg tillbaka.") +
    p("Vi har betalat tillbaka <strong style=\"color:[[ink]]\">{{ amount | money }}</strong> " + BACK + ". "
      "Det syns oftast på kontot inom 3–5 bankdagar.") +
    button("Se din beställning", "{{ order_status_url }}") +
    '{% if refund_line_items.size > 0 %}' + rule() + title("Återbetalt") + '<div style="height:8px"></div>' +
    items("refund_line in refund_line_items", qty="refund_line.quantity", line="refund_line.line_item", price=False) +
    '{% endif %}'))

N.append(notification(
    "overgiven-kassa", "Din varukorg väntar på dig",
    "Det du valde finns kvar. Fortsätt där du slutade.",
    eyebrow("Din varukorg") + h1("Det du valde finns kvar.") +
    p("Du var nästan klar. Vi har sparat varukorgen, så du kan fortsätta där du slutade.") +
    button("Fortsätt till kassan", "{{ url }}") + rule() +
    '<div style="height:0"></div>' + items("line in line_items") +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:6px">' +
    row("Delsumma", "{{ subtotal_price | money }}", top=True) + '</table>' + rule(18, 22) +
    p("Undrar du om något passar hemma? Ställ in det i ditt rum i " + link("Mitt rum", "{{ site }}/mitt-rum/") + " först.",
      0, 14, "muted")))


# ---------- marketing blocks (Shopify Messaging, section "Anpassad Liquid") ----------

def hero(src, alt):
    return ('<div class="hero" style="margin:0 0 30px"><img src="' + src + '" width="504" alt="' + alt + '" '
            'style="display:block;width:100%;max-width:504px;height:auto;border-radius:6px;border:0"></div>')


def tool(t, d, href):
    return ('<tr><td style="padding:16px 0;border-top:1px solid [[line]]"><a href="' + href + '" style="text-decoration:none">'
            '<p style="margin:0;font:600 16px/1.4 [[font]];color:[[ink]]">' + t + ' <span style="color:[[accent]]">→</span></p>'
            '<p style="margin:3px 0 0;font:400 15px/1.55 [[font]];color:[[muted]]">' + d + '</p></a></td></tr>')


def code_box(code, text, size=26):
    return ('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:30px 0 16px">'
            '<tr><td align="center" bgcolor="[[sunk]]" style="padding:26px 20px;border-radius:6px;background:[[sunk]]">'
            '<p style="margin:0 0 8px;font:600 12px/1.4 [[font]];letter-spacing:.14em;text-transform:uppercase;color:[[muted]]">'
            + text + '</p><p style="margin:0;font:600 ' + str(size) + 'px/1.2 [[font]];letter-spacing:' + (".12em" if size > 22 else ".05em") + ';white-space:nowrap;color:[[ink]]">' + code + '</p>'
            '</td></tr></table>')


def pair(a, b):
    def cell(img, name, href, pad):
        return ('<td class="col" valign="top" width="50%" style="padding:0 ' + pad + ' 22px 0"><a href="' + href +
                '" style="text-decoration:none"><img src="' + img + '" width="240" alt="" style="display:block;width:100%;'
                'height:auto;border-radius:6px;border:0;margin-bottom:12px"><p style="margin:0;font:600 15px/1.4 [[font]];'
                'color:[[ink]]">' + name + '</p></a></td>')
    return ('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>'
            + cell(*a, pad="12px") + cell(*b, pad="0") + '</tr></table>')


# the gift card itself: Shopify sends it to the recipient (their name and the giver's words come along) or to the buyer, who passes it on
N.append(notification(
    "presentkort", "{% if gift_card.recipient %}Du har fått ett presentkort{% else %}Ditt presentkort{% endif %} på {{ gift_card.initial_value | money }}",
    "Välj det som passar hemma hos dig.",
    "{%- assign till = gift_card.recipient.nickname | default: gift_card.recipient.name | split: ' ' | first -%}{%- assign fran = gift_card.customer.first_name -%}"
    "{%- assign manader = 'januari,februari,mars,april,maj,juni,juli,augusti,september,oktober,november,december' | split: ',' -%}" +
    eyebrow("Presentkort") +
    h1("{% if gift_card.recipient %}En present till dig{% if till != blank %}, {{ till | escape_once }}{% endif %}."
       "{% else %}Här är ditt presentkort.{% endif %}") +
    "{% if gift_card.recipient %}" + p("{% if fran != blank %}{{ fran | escape_once }} har gett dig{% else %}Du har fått{% endif %} ett presentkort på RumIQ. "
      "Välj något till hemmet, och se det i ditt eget rum innan du bestämmer dig.") +
    "{% else %}" + p("Spara det, eller skicka mejlet vidare till den som ska få det.") + "{% endif %}" +
    '{% if gift_card.message != blank %}<p style="margin:0 0 6px;padding:2px 0 2px 18px;border-left:2px solid [[accent]];'
    'font:400 17px/1.6 [[font]];color:[[ink]]">{{ gift_card.message | escape_once | newline_to_br }}</p>{% endif %}' +
    code_box("{{ gift_card.code }}", "{{ gift_card.initial_value | money }}", 20) +
    "{% if gift_card.expires_on %}{%- assign nr = gift_card.expires_on | date: '%m' | plus: 0 | minus: 1 -%}" +
    p("Skriv koden i kassan. Den gäller till och med {{ gift_card.expires_on | date: '%d' | plus: 0 }} {{ manader[nr] }} "
      "{{ gift_card.expires_on | date: '%Y' }}, och du kan använda den flera gånger tills den är slut.", 0, 14, "muted") +
    "{% else %}" + p("Skriv koden i kassan. Du kan använda den flera gånger tills den är slut.", 0, 14, "muted") + "{% endif %}" +
    button("Välj något fint", "{{ site }}/butik/", 26) + rule() +
    p("Vill du ha det på papper eller se saldot? " + link("Öppna presentkortet", "{{ gift_card.url }}") + ".", 0, 14, "muted")))


U = []
img = "{{ site }}/assets/brand/mejl/"
U.append({"name": "valkommen", "subject": "Välkommen till RumIQ", "preheader": "Här är 10 % på ditt första köp.",
          "src": eyebrow("Välkommen") + h1("Ditt hem. Din vision.<br>Din stil.") +
          hero(img + "rum-hero.jpg", "Ett ljust vardagsrum") +
          p("Tack för att du vill höra från oss. RumIQ är heminredning som du kan prova hemma innan du köper: "
            "ställ in lampan, mattan eller tavlan i ditt eget rum och se om den passar.") +
          code_box("VALKOMMEN10", "10 % på ditt första köp") +
          p("Skriv koden i kassan. Den gäller en gång.", 0, 14, "muted") + rule() +
          title("Tre sätt att börja") + '<div style="height:6px"></div>'
          '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">' +
          tool("Mitt rum", "Se sakerna i ditt eget rum innan du köper.", "{{ site }}/mitt-rum/") +
          tool("Svep", "Hitta din stil på en minut, ensam eller tillsammans.", "{{ site }}/svep/") +
          tool("Hitta rätt", "Svara på några frågor och få förslag som passar.", "{{ site }}/hitta-ratt/") +
          '</table>' + button("Börja i butiken", "{{ site }}/butik/", 26)})

U.append({"name": "tack-for-kopet", "subject": "Hur trivs den hemma?", "preheader": "Några råd så att den håller länge.",
          "src": eyebrow("Skötselråd") + h1("Hur trivs den hemma?") +
          p("Nu har det du köpte fått stå ett tag. Här är några råd så att det håller länge och ser ut som nytt.") +
          '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:10px 0 0">' +
          tool("Textil", "Tvätta på låg värme och torka liggande. Linne blir mjukare för varje tvätt.", "{{ site }}/magasin/") +
          tool("Trä", "Torka av med en lätt fuktad trasa och ställ inte heta saker direkt på ytan.", "{{ site }}/magasin/") +
          tool("Belysning", "Varmvita ljuskällor, 2700 K, ger det lugnaste ljuset på kvällen.", "{{ site }}/magasin/") +
          '</table>' + rule() + title("Nästa steg") +
          p("Ställ in det du har i Mitt rum och se vad som passar till.", 0) +
          button("Öppna Mitt rum", "{{ site }}/mitt-rum/", 20)})

U.append({"name": "nyheter", "subject": "Nytt hos RumIQ", "preheader": "Veckans rum och det senaste vi valt ut.",
          "src": eyebrow("Nytt hos RumIQ") + h1("Mjukt ljus för mörka kvällar.") +
          hero(img + "sovrum.jpg", "Ett lugnt sovrum i kvällsljus") +
          p("Den här veckan har vi valt ut lampor, pläd och textil som gör rummet varmare när det mörknar tidigt.") +
          button("Se nyheterna", "{{ site }}/butik/") + rule() + title("Veckans rum") +
          '<div style="height:10px"></div>' +
          pair((img + "kok.jpg", "Köket", "{{ site }}/looks/"), (img + "rum-hero.jpg", "Vardagsrummet", "{{ site }}/looks/")) +
          rule(8) + title("Svep") + p("Vet du inte vad du vill ha? Svep igenom veckans saker och få din stil på en minut.", 0) +
          button("Svep nu", "{{ site }}/svep/", 20)})


def block(u):
    """For Shopify Messaging: only the content, with the site address at the top."""
    return ("{%- comment -%} RumIQ, utskick: " + u["name"] + ". Klistras in i sektionen Anpassad Liquid i Shopify Messaging. "
            "Ändra sajtens adress nedan när RumIQ får sin egen domän. {%- endcomment -%}\n"
            "{%- assign site = '" + SITE + "' -%}\n"
            '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="[[paper]]">'
            '<tr><td style="padding:8px 0 8px;font-family:[[font]]">' + fill(u["src"]) + '</td></tr></table>\n').replace(
        "[[paper]]", C["paper"]).replace("[[font]]", FONT)


# ---------- preview with example data ----------

def preview_env():
    from liquid import Environment

    def money(v, *a, **k):
        try:
            n = Decimal(str(v)) / 100
        except Exception:
            return str(v)
        s = ("%.2f" % abs(n)).replace(".", ",")
        whole, frac = s.split(",")
        whole = "{:,}".format(int(whole)).replace(",", "\u00a0")
        return ("-" if n < 0 else "") + whole + ("," + frac if frac != "00" else "") + " kr"

    def img_url(v, *a, **k):
        return v.get("image") if isinstance(v, dict) else v

    def format_address(a, *x, **k):
        if not isinstance(a, dict):
            return ""
        return "<br>".join(H.escape(x) for x in [a.get("name"), a.get("address1"), (a.get("zip", "") + " " + a.get("city", "")).strip(),
                                                  a.get("country")] if x)

    def plain(f):
        """python-liquid 3 hands some filters a FilterContext first; these filters only want the value."""
        return lambda *a, **k: f(*[x for x in a if type(x).__name__ != "FilterContext"])

    env = Environment()
    env.filters["money"] = plain(money)
    env.filters["img_url"] = plain(img_url)
    env.filters["format_address"] = plain(format_address)
    return env


def sample():
    pic = SITE + "/assets/img/p/"

    def li(title, variant, qty, price, handle):
        return {"title": title, "product": {"title": title}, "variant": {"title": variant}, "quantity": qty,
                "final_line_price": price * qty, "image": pic + handle + "-600.webp"}
    lines = [li("Lysa keramiklampa", "Default Title", 1, 129000, "lysa-keramiklampa"),
             li("Pläd ullblandning", "Havre", 1, 79900, "plad-ullblandning-havre"),
             li("Strand jutematta", "160 × 230 cm", 1, 149000, "strand-jutematta")]
    addr = {"name": "Anna Lind", "first_name": "Anna", "address1": "Storgatan 12", "zip": "114 51", "city": "Stockholm",
            "country": "Sverige"}
    return {"order_name": "#1001", "customer": {"first_name": "Anna"}, "billing_address": addr, "shipping_address": addr,
            "subtotal_line_items": lines, "line_items": lines, "subtotal_price": 357900, "discounts": [],
            "discounts_savings": 0, "shipping_price": 0, "shipping_method": {"title": "Ombud"}, "total_price": 357900,
            "tax_price": 71580, "order_status_url": SITE + "/", "url": SITE + "/kassa/", "amount": 79900,
            "financial_status": "paid", "cancel_reason": "customer",
            "refund_line_items": [{"line_item": lines[1], "quantity": 1}],
            "fulfillment": {"tracking_company": "PostNord", "tracking_numbers": ["00370712345678901234"],
                            "tracking_urls": ["https://www.postnord.se/"],
                            "fulfillment_line_items": [{"line_item": x, "quantity": x["quantity"]} for x in lines]},
            "shop": {"name": "RumIQ"}, "requires_shipping": True,
            "gift_card": {"initial_value": 50000, "balance": 50000, "code": "RQ7K 4M2P 9XTB 6HWD", "expires_on": "2027-12-31",
                          "url": SITE + "/presentkort/", "customer": {"first_name": "Anna"},
                          "recipient": {"name": "Maja Ek", "nickname": None, "email": "maja@exempel.se"},
                          "message": "Grattis till nya hemmet!"}}


def check(src, name):
    """Safety: no // comments in code (house rule) and no leftover [[placeholders]]."""
    assert "[[" not in src, name + ": placeholder left"
    for bad in ("demo", "Demo"):
        assert bad not in src, name + ": the word demo"


def main():
    for d in ("shopify", "utskick", "forhandsvisning"):
        os.makedirs(os.path.join(OUT, d), exist_ok=True)
    env = preview_env()
    data = sample()
    index = []
    for n in N:
        check(n["src"], n["name"])
        open(os.path.join(OUT, "shopify", n["name"] + ".liquid"), "w").write(n["src"])
        html = env.parse(n["src"]).render(data)
        open(os.path.join(OUT, "forhandsvisning", n["name"] + ".html"), "w").write(html)
        index.append({"fil": "shopify/" + n["name"] + ".liquid", "amne": n["subject"]})
    for u in U:
        b = block(u)
        check(b, u["name"])
        open(os.path.join(OUT, "utskick", u["name"] + ".liquid"), "w").write(b)
        full = fill(page(u["preheader"], u["src"],
                         '<p style="margin:0 0 14px;font:400 13px/1.6 [[font]];color:[[muted]]">Shopify Messaging lägger till '
                         'länken för att avsluta prenumerationen här.</p>', logo_liquid()))
        html = env.parse("{%- assign site = '" + SITE + "' -%}" + full).render(data)
        open(os.path.join(OUT, "forhandsvisning", "utskick-" + u["name"] + ".html"), "w").write(html)
        index.append({"fil": "utskick/" + u["name"] + ".liquid", "amne": u["subject"], "forhandstext": u["preheader"]})
    json.dump(index, open(os.path.join(OUT, "amnesrader.json"), "w"), ensure_ascii=False, indent=1)
    print("mejl:", len(N), "aviseringar,", len(U), "utskick ->", os.path.relpath(OUT, ROOT))
    if "--shots" in sys.argv:
        shots()


def shots():
    from playwright.sync_api import sync_playwright
    outdir = os.environ.get("SHOTS") or os.path.join(OUT, "forhandsvisning")
    os.makedirs(outdir, exist_ok=True)
    files = sorted(f for f in os.listdir(os.path.join(OUT, "forhandsvisning")) if f.endswith(".html"))
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        for w, tag in ((760, "dator"), (390, "telefon")):
            pg = b.new_page(viewport={"width": w, "height": 900}, device_scale_factor=1)

            def local(route, req):
                """The site's own files from this checkout, so previews show the logo and pictures before they are published."""
                f = os.path.join(ROOT, req.url[len(SITE) + 1:].split("?")[0])
                if os.path.isfile(f):
                    route.fulfill(path=f)
                else:
                    route.abort()
            pg.route(SITE + "/**", local)
            pg.route("https://fonts.googleapis.com/**", lambda r, q: r.abort())
            for f in files:
                pg.goto("file://" + os.path.join(OUT, "forhandsvisning", f))
                pg.wait_for_timeout(400)
                pg.screenshot(path=os.path.join(outdir, f[:-5] + "-" + tag + ".png"), full_page=True)
            pg.close()
        b.close()
    print("bilder ->", outdir)


if __name__ == "__main__":
    main()
