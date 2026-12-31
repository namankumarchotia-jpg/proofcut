import pathlib
seen = pathlib.Path.home()/"workspace/proofcut-technique-research/seen.md"
existing = seen.read_text()
ig_codes = """DfrqSi_utK5 Df2AQduMD7_ Dg5ojP1N8Sj Df7lmWRN_DI DGCr2LJJXog DPJH-X1EimU DRMoIHekZgq DHF-BYKyGp6 DJrlfcnvQ3_ DX_-riomQYU DKzSl1ysoFd DO_NF2akrQ1 DYOPqxMvRRl DKR0btxoHF0 DIopnbLghN5 DJbseQ5xm5c DgIZTxhyEJz DMAlADTpYjb DRbiQVrCKT4 DbYUju3JN-0 DR4wnbFjxvt DIp6AGCPJE4 DZ2kWwcNixT DHTCaFOhy5R DRgli6ZDCbe DE_Z7IRy0XN""".split()
urls = [f"https://www.instagram.com/reel/{c}/" for c in ig_codes]
yt = """fH_6iL2EmHM rCyc1pF6hvo CdyTIng0M8Q xSMenbNgShc eraB3u3e7aM pvdhQnetu9o eSpXBitApjY uFzwPU4wyvE Lfh6P7lK6SA ZY-rlV4NKn4 PE-K1uoq35c j4mjkb3nDec 9jRZIqPQHm8 9yigTh74zJo Z0sZKDJd9Vg 5fKZn5b_xCI 3HxNEDzgIsc susy8nDxCXw 9qLPY18FKA4 uVRai9yGX90 WlRt8Ov4kBk IMrkx7jjx80 mfvdXlE46ts BLKhZBNCnYc MB4sEOU1oGg STVF_EhRopI m8J7t1JXCLA 5uihauQUGTQ rNa-WM9vrw4 MavEFMspbbg BrZZaqwAl7M 7c0B5lzBa0A FVR8zz8ci2k oclSK38BLlk XoicCoKkgn8 h6L8W6Vg760 2Cjq7LXOuvc hfdc31MGlfs Q5Y5iqVNrls 1qJS0U3FCbI J0ydlAqg6_8 HBjDnwiTePw NuGa6EZc7f8 RxSBAU1KRAc OAH0MoAv2CI 4yqHPh7oQBI ueVYvOpBuGc s0JiQqG11_U YeQxX7Z6-u0 NYbiaP_t_9I u6dEoWmvS6E mkxQbezRaDU rtLb-wD77PY 34LYe3-gedM YIy8_pqy6_A KmbEjy0UBT8 3cWswmjL_4o LXSxrLIxoaA cSsbIa464NE 4Xtf4nCN2Rs 7to8TC5sJVc 0eIN-Zdt39Q 2xGQoJ7kk8I PMOQS9RStEw OSIV6-_YwaY Vcx3KqBv7lU LkpPB39UhdQ LmXpbP7dD48 Xqy9L-88wcw 7I50PECz7SU 2byPP_9F0-Q ZOEAN4uPss8 3QIDSv1hULw 5qOJfD0w7NM YFHcbdCUO7M 09SIc6HLw4w WV62H7BAeFs au7MalbNPsw VgcYlBRrhWI zLAwp0V1vng SYnpqCx8O_Y bq6XufhM14c SS1EFuVlEUc zb-5DG5ySYs FQSYvaQzxiQ KS4GuYap7gg dru9WO90e6g d5cxElwUeao rEjRKTJ0f6Y NHEi1Q9K58w sv3gTUtSDh4 _23brTdQKVw 35YxtT7PNes LXNIs6g99M8""".split()
urls += [f"https://www.youtube.com/watch?v={c}" for c in yt]
urls += """https://www.whattoupload.com/blog/how-the-instagram-algorithm-works
https://www.dataslayer.ai/blog/instagram-algorithm-2025-complete-guide-for-marketers
https://naspenhq.com/journal/how-the-instagram-algorithm-works/
https://handlepilot.com/blog/instagram-algorithm
https://greenfroglabs.com/blog/tiktok-algorithm-2026-brand-strategy
http://crownsocialagency.com/blog/tiktok-fyp-reverse-engineering-why-completion-rate-outweighs-everything-else
https://tiktokoperator.co/posts/reading-tiktok-watch-time-and-retention-graphs
https://www.dataslayer.ai/blog/tiktok-algorithm-2025-complete-guide-for-marketers
https://HHF.org/blogs/captioned-isnt-the-same-as-readable
https://psycnet.apa.org/record/2009-17719-004
https://dcmp.org/learn/static-assets/nadh30.pdf
https://pubmed.ncbi.nlm.nih.gov/8865768/
https://trymimic.outrankblog.com/caption-style
https://eric.ed.gov/?id=ED434446
https://vidirexa.com/guides/readable-colours-and-safe-flashing
http://getinstacap.com/blog/caption-color-contrast-accessibility-guide
https://sosyally.com/academy/on-screen-text-readability-vertical-video/
https://www.gotube.in/2026/12/shorts-reels-subtitle-readability-simulator.html
https://www.scitepress.org/publishedPapers/2025/147426/pdf/index.html
https://pdfs.semanticscholar.org/3f0a/295a4b836ffb4801235aa71012fdd58948db.pdf
https://visualreview.net/revVISUAL/article/download/6281/4720/30144
https://mdpi-res.com/d_attachment/jtaer/jtaer-20-00069/article_deploy/jtaer-20-00069.pdf?version=1744111947
https://everpop.app/blog/youtube-shorts-algorithm-2026-what-actually-matters
https://www.scriptsea.com/blog/how-to-get-more-views-on-youtube-shorts
https://iamtuber.com/shorts/how-to-go-viral-on-youtube-short/
https://hexwave.ai/blog/youtube-shorts-recommendations
https://kreatix.cc/learn/instagram-original-content/
https://www.creatorchecks.com/guides/instagram-reels-not-recommended/
https://musubiclip.com/blog/how-to-get-more-views-on-reels-india/
https://fluno.arclair.com/guides/reels-views/
https://jsm-loudness.com/articles/tiktok-loudness
https://billoxd.site/articles/audio-optimization-short-form-video-lufs-limiting-guide
https://magicmaster.pro/blog/tiktok-mastering-loudness
https://www.soundslankamusic.com/2026/11/ai-mastering-tiktok-guide.html
https://www.w3.org/WAI/GL/2013/WD-UNDERSTANDING-WCAG20-20130314/seizure-does-not-violate
https://w3c.github.io/wcag/understanding/three-flashes.html
https://www.w3.org/WAI/WCAG21/Understanding/three-flashes-or-below-threshold.html
https://w3c.github.io/wcag21/understanding/three-flashes-or-below-threshold.html
https://aitoolsforapps.com/capcut-srt-subtitles-edit-plan-png-titles-245/blog/vertical-video-subtitles-characters-per-line-cps
https://fastclips.app/learn/captions-for-clips
https://capsai.co/blogs/subtitle-font-size-for-reels-shorts-and-tiktok
https://www.autocaption.studio/blogs/best-font-for-subtitles
https://www.xicplay.com/en/blog/caption-design-video-sound-off/
https://www.captioncraft.studio/guides/subtitle-guidelines
https://ddd.uab.cat/pub/artpub/2018/238546/joueyemov_a2018v11n3p2.pdf
https://pmc.ncbi.nlm.nih.gov/articles/PMC7901653/
https://mdpi-res.com/d_attachment/jemr/jemr-11-00027/article_deploy/jemr-11-00027.pdf?version=1735118074
https://bop.unibe.ch/JEMR/article/view/4267
https://bop.unibe.ch/JEMR/article/view/4214
https://secondtake.studio/blog/trial-reels/
https://reelstud.io/en/instagram-trial-reels
https://www.soundstripe.com/blogs/what-are-instagram-trial-reels
https://photostretcher.com/blog/instagram-trial-reels/
https://www.jatjournal.org/index.php/jat/article/download/339/148
https://dl.acm.org/doi/10.1145/3772318.3791868
https://www.astigmotion.com/insights/captions-subtitles-and-silent-autoplay-viewing
https://dl.acm.org/doi/full/10.1145/3772318.3791868
https://www.asendify.co/blog/do-emoji-in-captions-help-or-hurt-retention/
https://dl.acm.org/doi/abs/10.1007/978-3-031-93730-9_13
https://trendino.app/reels-export-settings/
https://editstudio.pages.dev/guides/compress-video-instagram-reels-tiktok-sharp-uploads-under-limit
https://reelcatch.app/guide-instagram-reels-video-encoding-bitrate
https://becheloon.com/en/blog/best-instagram-reels-export-settings
https://domer.io/blog/instagram-video-quality-and-captions-creator-guide
https://speechstep.com/how-fast-should-you-talk
https://kolaread.com/blog/best-listening-speed-for-studying
https://jusnod.com/words-per-minute
https://precursors.nl/articles/best-audiobook-speed/
https://www.upf.edu/en/web/humanitats/noticies/-/asset_publisher/tclOfFgGUeZL/content/moderar-la-velocitat-de-la-parla-augmenta-l-efectivitat-del-missatge/10193""".splitlines()
new = [u for u in dict.fromkeys(urls) if u not in existing]
with seen.open("a") as f:
    for u in new:
        f.write(f"- 2026-12-29 — {u}\n")
print(f"appended {len(new)} of {len(urls)}")
