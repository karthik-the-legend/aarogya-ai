# Third-party notices

Everything below is stored inside the app and website. Nothing is loaded from another company's server.
The app shows the same credits under **Profile → Licences**, and the website shows the 3D body credit at the bottom of every page.

| What | Used for | Licence | Source |
|---|---|---|---|
| BodyParts3D, © The Database Center for Life Science | 3D body and all body pictures (`web/img/body.dat`, `web/img/flat.webp`, `web/site/p-*.webp`) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | https://dbarchive.biosciencedbc.jp/en/bodyparts3d/ |
| three.js 0.188 | Drawing the 3D body (`web/js/vendor/three.js`, only the parts used) | MIT | https://github.com/mrdoob/three.js |
| Lucide | Icons (`web/icons/sprite.svg`) | ISC | https://github.com/lucide-icons/lucide |
| Plus Jakarta Sans | Headings | SIL Open Font License 1.1 | https://github.com/tokotype/PlusJakartaSans |
| Inter | Text | SIL Open Font License 1.1 | https://github.com/rsms/inter |
| Noto Sans (Devanagari, Bengali, Telugu, Tamil, Gujarati, Kannada, Oriya, Malayalam, Gurmukhi) | Indian languages | SIL Open Font License 1.1 | https://github.com/notofonts |
| Capacitor 6 | Android app shell | MIT | https://github.com/ionic-team/capacitor |

## Changes made

- **BodyParts3D:** shapes were simplified and joined by `tools/anatomy.py` and colours were added. The head was restyled as a teaching mannequin (closed eyelids, plain ears and softer features; the original has no ears), the muscle of the heart's two lower chambers was worked out from the space inside them, and the shorts were drawn for this app. The flat pictures are made from the same model.
- **Fonts:** cut down to the letters needed. `name-*.woff2` hold only the names of the languages.
- **Lucide:** only the icons used are kept. The person, body and logo drawings were made for this app.

## Health information

- MedlinePlus (US National Library of Medicine): public domain.
- World Health Organization fact sheets: CC BY-NC-SA 3.0 IGO, which allows **non-commercial** use only.
- Other CDC, NIH and WHO documents are listed in `data/`. Each answer and guide names its source.

## MIT License (three.js, Capacitor)

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: the above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

Copyright © three.js authors. Copyright © Drifty Co. (Capacitor).

## ISC License (Lucide)

Copyright © Lucide Contributors. Portions are from Feather, MIT, copyright © Cole Bemis.

Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

## SIL Open Font License 1.1 (all fonts)

Copyright notices are kept inside the font files. The full licence text is at https://openfontlicense.org. The fonts may be used, changed and shared, but not sold on their own.
