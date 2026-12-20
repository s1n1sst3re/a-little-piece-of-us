# A LITTLE PIECE OF US

A small static memory page, intended to be opened from a personal NFC link.

## Publish

In the repository settings, open **Pages** and select **Deploy from a branch** → **main** → **/ (root)**. Save and wait for the Pages build to complete.

## Search visibility and access

The page sends a `noindex` directive to search engines and has no sitemap or intentional inbound links. The normal root address shows only a quiet invitation screen; the intended NFC URL has an additional query parameter.

These measures make accidental discovery less likely, but they are **not security controls**. The query value is present in this public repository's source code and can be found by someone who inspects it. The repository and any files stored in it remain public. Anyone who obtains the NFC URL can open the page, and the URL may be shared or copied.

## Photos

The gallery is currently a layout draft. Add only the selected photos and video that are meant to be on the site to `assets/photos/` and `assets/video/`. Do not upload a full chat-export archive: it may contain private messages or other files that are not intended for the public site.
