#!/usr/bin/env python3
"""Gera arquivos de áudio de teste para a Trilha (MP3, FLAC, OGG, Opus, M4A, WAV).

Cobre variações reais de tags: ID3v2.2/2.3/2.4, UTF-16, unsynchronisation,
ID3v1, FLAC 24-bit com capa, FLAC com ID3 na frente, Vorbis/Opus com
METADATA_BLOCK_PICTURE, M4A com moov no início e no fim, ALAC, WAV com
LIST INFO e com chunk ID3, arquivos sem tags (inferência pelo caminho) e
títulos maliciosos (teste de escape de HTML).

Uso:   python3 tests/make_fixtures.py <pasta_destino>
Requer: ffmpeg no PATH, pip install mutagen pillow
Saída: <pasta_destino>/biblioteca/... e <pasta_destino>/expected.json
"""
import base64, json, os, subprocess, sys
from pathlib import Path

from PIL import Image, ImageDraw
from mutagen.flac import FLAC, Picture
from mutagen.id3 import ID3, APIC, TALB, TCON, TDRC, TIT2, TPE1, TPE2, TPOS, TRCK, TXXX, USLT
from mutagen.mp4 import MP4, MP4Cover
from mutagen.oggopus import OggOpus
from mutagen.oggvorbis import OggVorbis
from mutagen.wave import WAVE
import mutagen

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "fixtures").resolve()
LIB = OUT / "biblioteca"
TMP = OUT / "_tmp"
EXPECTED = {}


def sh(*args):
    subprocess.run(args, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def cover(path, size, c1, c2, fmt):
    img = Image.new("RGB", (size, size), c1)
    d = ImageDraw.Draw(img)
    for i in range(size):  # degradê diagonal simples
        t = i / size
        col = tuple(int(c1[k] * (1 - t) + c2[k] * t) for k in range(3))
        d.line([(i, 0), (0, i)], fill=col, width=2)
        d.line([(size - 1, i), (i, size - 1)], fill=col, width=2)
    d.ellipse([size * 0.3, size * 0.3, size * 0.7, size * 0.7], outline=(255, 255, 255), width=max(2, size // 60))
    img.save(path, fmt, quality=88)
    return path.read_bytes()


def tone(path, freqs, seconds=8, rate=44100, extra=()):
    expr = "+".join(f"0.18*sin({f}*2*PI*t)" for f in freqs)
    sh("ffmpeg", "-y", "-f", "lavfi", "-i", f"aevalsrc='{expr}|{expr}':s={rate}:d={seconds}", *extra, str(path))


def syncsafe(n):
    return bytes([(n >> 21) & 0x7F, (n >> 14) & 0x7F, (n >> 7) & 0x7F, n & 0x7F])


def strip_id3(data):
    if data[:3] == b"ID3":
        size = 10 + ((data[6] & 0x7F) << 21 | (data[7] & 0x7F) << 14 | (data[8] & 0x7F) << 7 | (data[9] & 0x7F))
        return data[size:]
    return data


def expect(rel, **kw):
    EXPECTED[rel] = kw


def length(path):
    return round(mutagen.File(path).info.length, 3)


def main():
    for p in (LIB, TMP):
        p.mkdir(parents=True, exist_ok=True)
    jpg = cover(TMP / "cover.jpg", 600, (231, 76, 60), (44, 62, 80), "JPEG")
    png = cover(TMP / "cover.png", 500, (39, 174, 96), (241, 196, 15), "PNG")
    jpg2 = cover(TMP / "cover2.jpg", 400, (52, 152, 219), (155, 89, 182), "JPEG")

    lrc = "[00:00.50]Primeira linha da canção\n[00:03.20]Segunda linha, com acentuação\n[00:06.00]Fim"

    # 1) MP3 VBR, ID3v2.4 UTF-8, multi-artista, capa JPEG, letra sincronizada, ReplayGain
    a = LIB / "Maré Alta" / "Faróis (2021)"
    a.mkdir(parents=True, exist_ok=True)
    f = a / "02 Canção do Mar.mp3"
    tone(TMP / "t1.wav", [220, 277, 330])
    sh("ffmpeg", "-y", "-i", str(TMP / "t1.wav"), "-c:a", "libmp3lame", "-q:a", "3", "-map_metadata", "-1", "-id3v2_version", "0", "-write_id3v1", "0", str(f))
    t = ID3()
    t.add(TIT2(encoding=3, text="Canção do Mar"))
    t.add(TPE1(encoding=3, text=["Maré Alta", "Convidada Especial"]))
    t.add(TPE2(encoding=3, text="Maré Alta"))
    t.add(TALB(encoding=3, text="Faróis"))
    t.add(TDRC(encoding=3, text="2021-03-04"))
    t.add(TRCK(encoding=3, text="2/9"))
    t.add(TPOS(encoding=3, text="1/2"))
    t.add(TCON(encoding=3, text="MPB"))
    t.add(APIC(encoding=3, mime="image/png", type=6, desc="CD", data=png))
    t.add(APIC(encoding=3, mime="image/jpeg", type=3, desc="Capa", data=jpg))
    t.add(USLT(encoding=3, lang="por", desc="", text=lrc))
    t.add(TXXX(encoding=3, desc="REPLAYGAIN_TRACK_GAIN", text="-6.50 dB"))
    t.save(f, v2_version=4)
    expect(str(f.relative_to(LIB)), title="Canção do Mar", artists=["Maré Alta", "Convidada Especial"], albumArtist="Maré Alta",
           album="Faróis", year=2021, track=2, trackTotal=9, disc=1, discTotal=2, genre="MPB", codec="MP3",
           duration=length(f), tol=0.12, picture=("image/jpeg", len(jpg)), discPicture=("image/png", len(png)), lyricsStart="[00:00.50]", rgTrack=-6.5, sampleRate=44100)

    # 2) MP3 CBR 192k com cabeçalho Info, ID3v2.3 UTF-16, gênero numérico, capa PNG, título japonês
    f = a / "05 夜の海.mp3"
    sh("ffmpeg", "-y", "-i", str(TMP / "t1.wav"), "-c:a", "libmp3lame", "-b:a", "192k", "-map_metadata", "-1", "-id3v2_version", "0", "-write_id3v1", "0", str(f))
    t = ID3()
    t.add(TIT2(encoding=1, text="夜の海"))
    t.add(TPE1(encoding=1, text="Maré Alta"))
    t.add(TALB(encoding=1, text="Faróis"))
    t.add(TCON(encoding=1, text="(17)"))
    t.add(TDRC(encoding=1, text="1998"))
    t.add(TRCK(encoding=1, text="5"))
    t.add(APIC(encoding=1, mime="image/png", type=3, desc="Frente", data=png))
    t.save(f, v2_version=3)
    expect(str(f.relative_to(LIB)), title="夜の海", artists=["Maré Alta"], album="Faróis", year=1998, track=5, genre="Rock",
           codec="MP3", duration=length(f), tol=0.12, picture=("image/png", len(png)), bitrate=192000)

    # 3) MP3 CBR sem Xing + ID3v2.2 artesanal (TT2/TP1/TAL/TRK/TYE/PIC)
    b = LIB / "Estúdio Quintal" / "Antigo"
    b.mkdir(parents=True, exist_ok=True)
    f = b / "01 Tag Antiga.mp3"
    tone(TMP / "t2.wav", [196, 247])
    sh("ffmpeg", "-y", "-i", str(TMP / "t2.wav"), "-c:a", "libmp3lame", "-b:a", "128k", "-write_xing", "0", "-map_metadata", "-1", "-id3v2_version", "0", "-write_id3v1", "0", str(TMP / "raw3.mp3"))
    tf = lambda fid, text: (fid, b"\x00" + text.encode("latin-1") + b"\x00")
    frames = [tf("TT2", "Tag Antiga"), tf("TP1", "Estúdio Quintal"), tf("TAL", "Antigo"), tf("TRK", "1/3"), tf("TYE", "1994"),
              ("PIC", b"\x00JPG\x03capa\x00" + jpg2)]
    body = b"".join(fid.encode() + len(d).to_bytes(3, "big") + d for fid, d in frames) + b"\x00" * 128
    f.write_bytes(b"ID3\x02\x00\x00" + syncsafe(len(body)) + body + (TMP / "raw3.mp3").read_bytes())
    expect(str(f.relative_to(LIB)), title="Tag Antiga", artists=["Estúdio Quintal"], album="Antigo", year=1994, track=1, trackTotal=3,
           codec="MP3", duration=8.0, tol=0.2, picture=("image/jpeg", len(jpg2)), bitrate=128000)

    # 4) MP3 com ID3v2.3 + flag de unsynchronisation (capa JPEG tem muitos 0xFF)
    f = b / "02 Dessincronizada.mp3"
    t = ID3()
    t.add(TIT2(encoding=1, text="Dessincronizada"))
    t.add(TPE1(encoding=1, text="Estúdio Quintal"))
    t.add(TALB(encoding=1, text="Antigo"))
    t.add(TRCK(encoding=1, text="2/3"))
    t.add(APIC(encoding=0, mime="image/jpeg", type=3, desc="", data=jpg2))
    t.save(TMP / "tag4.mp3", v2_version=3, padding=lambda info: 0)
    raw = (TMP / "tag4.mp3").read_bytes()
    size = (raw[6] << 21) | (raw[7] << 14) | (raw[8] << 7) | raw[9]
    tbody = raw[10:10 + size]
    out = bytearray()
    for i, x in enumerate(tbody):
        out.append(x)
        if x == 0xFF and (i + 1 == len(tbody) or tbody[i + 1] == 0x00 or tbody[i + 1] & 0xE0 == 0xE0):
            out.append(0x00)
    f.write_bytes(b"ID3\x03\x00\x80" + syncsafe(len(out)) + bytes(out) + (TMP / "raw3.mp3").read_bytes())
    expect(str(f.relative_to(LIB)), title="Dessincronizada", artists=["Estúdio Quintal"], album="Antigo", track=2,
           codec="MP3", duration=8.0, tol=0.2, picture=("image/jpeg", len(jpg2)))

    # 5) MP3 só com ID3v1
    f = b / "03 So V1.mp3"
    v1 = bytearray(b"TAG")
    for text, n in (("So V1", 30), ("Estudio Quintal", 30), ("Antigo", 30), ("1995", 4), ("comentario", 28)):
        v1 += text.encode("latin-1").ljust(n, b"\x00")
    v1 += bytes([0, 3, 8])  # zero, faixa 3, gênero 8 = Jazz
    f.write_bytes((TMP / "raw3.mp3").read_bytes() + bytes(v1))
    expect(str(f.relative_to(LIB)), title="So V1", artists=["Estudio Quintal"], album="Antigo", year=1995, track=3, genre="Jazz",
           codec="MP3", duration=8.0, tol=0.2, picture=None)

    # 6) MP3 sem nenhuma tag, em pasta Artista/Álbum (Ano) com folder.jpg
    c = LIB / "Artista Teste" / "Álbum Sem Tags (2003)"
    c.mkdir(parents=True, exist_ok=True)
    f = c / "03 - Faixa Três.mp3"
    f.write_bytes((TMP / "raw3.mp3").read_bytes())
    (c / "folder.jpg").write_bytes(jpg2)
    expect(str(f.relative_to(LIB)), title="", artists=[], album="", codec="MP3", duration=8.0, tol=0.2, picture=None,
           pathTitle="Faixa Três", pathTrack=3, pathAlbum="Álbum Sem Tags", pathYear=2003, pathArtist="Artista Teste", folderCover=True)

    # 7) FLAC 24-bit/96 kHz completo
    d = LIB / "Coral de Vidro" / "Alta Definição"
    d.mkdir(parents=True, exist_ok=True)
    f = d / "01 Abertura.flac"
    tone(TMP / "t3.wav", [261.6, 329.6, 392.0], rate=96000, extra=("-c:a", "pcm_s32le"))
    sh("ffmpeg", "-y", "-i", str(TMP / "t3.wav"), "-c:a", "flac", "-sample_fmt", "s32", "-bits_per_raw_sample", "24", "-map_metadata", "-1", str(f))
    fl = FLAC(f)
    fl["TITLE"] = "Abertura"
    fl["ARTIST"] = ["Coral de Vidro", "Orquestra Convidada"]
    fl["ALBUMARTIST"] = "Coral de Vidro"
    fl["ALBUM"] = "Alta Definição"
    fl["DATE"] = "2019-11-02"
    fl["TRACKNUMBER"] = "1"
    fl["TRACKTOTAL"] = "9"
    fl["DISCNUMBER"] = "1"
    fl["GENRE"] = "Clássica"
    fl["LYRICS"] = "Letra sem marcação de tempo\nSegunda linha"
    fl["REPLAYGAIN_TRACK_GAIN"] = "-3.20 dB"
    pic = Picture()
    pic.type, pic.mime, pic.data, pic.width, pic.height, pic.depth = 3, "image/jpeg", jpg, 600, 600, 24
    fl.add_picture(pic)
    fl.save()
    expect(str(f.relative_to(LIB)), title="Abertura", artists=["Coral de Vidro", "Orquestra Convidada"], albumArtist="Coral de Vidro",
           album="Alta Definição", year=2019, track=1, trackTotal=9, disc=1, genre="Clássica", codec="FLAC", lossless=True,
           sampleRate=96000, bitsPerSample=24, duration=length(f), tol=0.01, picture=("image/jpeg", len(jpg)), lyricsStart="Letra sem", rgTrack=-3.2)

    # 8) FLAC 16-bit sem capa, faixa no formato 03/12
    f = d / "03 Segunda.flac"
    tone(TMP / "t4.wav", [293.7, 370])
    sh("ffmpeg", "-y", "-i", str(TMP / "t4.wav"), "-c:a", "flac", "-map_metadata", "-1", str(f))
    fl = FLAC(f)
    fl["TITLE"], fl["ARTIST"], fl["ALBUM"], fl["TRACKNUMBER"], fl["DATE"] = "Segunda", "Coral de Vidro", "Alta Definição", "03/12", "2019"
    fl.save()
    expect(str(f.relative_to(LIB)), title="Segunda", artists=["Coral de Vidro"], album="Alta Definição", track=3, trackTotal=12,
           codec="FLAC", sampleRate=44100, bitsPerSample=16, duration=length(f), tol=0.01, picture=None)

    # 9) FLAC com ID3v2 na frente (alguns programas fazem isso)
    f = d / "04 Com ID3 na Frente.flac"
    sh("ffmpeg", "-y", "-i", str(TMP / "t4.wav"), "-c:a", "flac", "-map_metadata", "-1", str(TMP / "t9.flac"))
    fl = FLAC(TMP / "t9.flac")
    fl["TITLE"], fl["ARTIST"], fl["ALBUM"], fl["TRACKNUMBER"] = "Com ID3 na Frente", "Coral de Vidro", "Alta Definição", "4"
    fl.save()
    (TMP / "id3only.bin").write_bytes(b"")
    t = ID3()
    t.add(TIT2(encoding=3, text="Título que vem do ID3"))
    t.save(TMP / "id3only.bin", v2_version=3, padding=lambda info: 0)
    f.write_bytes((TMP / "id3only.bin").read_bytes() + (TMP / "t9.flac").read_bytes())
    expect(str(f.relative_to(LIB)), title="Com ID3 na Frente", artists=["Coral de Vidro"], album="Alta Definição", track=4, codec="FLAC",
           duration=length(TMP / "t9.flac"), tol=0.01, picture=None)

    # 10) OGG Vorbis com METADATA_BLOCK_PICTURE
    e = LIB / "Outro Mar" / "Ondas Livres"
    e.mkdir(parents=True, exist_ok=True)
    f = e / "01 Vento Sul.ogg"
    sh("ffmpeg", "-y", "-i", str(TMP / "t2.wav"), "-c:a", "libvorbis", "-q:a", "4", "-map_metadata", "-1", str(f))
    o = OggVorbis(f)
    o["TITLE"], o["ARTIST"], o["ALBUM"], o["DATE"], o["TRACKNUMBER"], o["GENRE"] = "Vento Sul", "Outro Mar", "Ondas Livres", "2015", "1", "Indie"
    pic = Picture()
    pic.type, pic.mime, pic.data = 3, "image/png", png
    o["METADATA_BLOCK_PICTURE"] = [base64.b64encode(pic.write()).decode("ascii")]
    o.save()
    expect(str(f.relative_to(LIB)), title="Vento Sul", artists=["Outro Mar"], album="Ondas Livres", year=2015, track=1, genre="Indie",
           codec="Vorbis", sampleRate=44100, duration=length(f), tol=0.05, picture=("image/png", len(png)))

    # 11) Opus com capa
    f = e / "02 Maresia.opus"
    sh("ffmpeg", "-y", "-i", str(TMP / "t1.wav"), "-c:a", "libopus", "-b:a", "96k", "-map_metadata", "-1", str(f))
    o = OggOpus(f)
    o["TITLE"], o["ARTIST"], o["ALBUM"], o["TRACKNUMBER"] = "Maresia", "Outro Mar", "Ondas Livres", "2"
    pic = Picture()
    pic.type, pic.mime, pic.data = 3, "image/jpeg", jpg2
    o["METADATA_BLOCK_PICTURE"] = [base64.b64encode(pic.write()).decode("ascii")]
    o.save()
    expect(str(f.relative_to(LIB)), title="Maresia", artists=["Outro Mar"], album="Ondas Livres", track=2, codec="Opus",
           duration=length(f), tol=0.05, picture=("image/jpeg", len(jpg2)))

    # 12) M4A AAC com moov no início (faststart) e 13) com moov no fim
    g = LIB / "Trio Garoa" / "Café Duplo"
    g.mkdir(parents=True, exist_ok=True)
    for name, flags, title in (("01 Expresso.m4a", ("-movflags", "+faststart"), "Expresso"), ("02 Coado.m4a", (), "Coado")):
        f = g / name
        sh("ffmpeg", "-y", "-i", str(TMP / "t4.wav"), "-c:a", "aac", "-b:a", "128k", "-map_metadata", "-1", *flags, str(f))
        m = MP4(f)
        m["\xa9nam"], m["\xa9ART"], m["aART"], m["\xa9alb"], m["\xa9day"] = [title], ["Trio Garoa"], ["Trio Garoa"], ["Café Duplo"], ["2012"]
        m["trkn"], m["disk"], m["\xa9gen"] = [(int(name[:2]), 10)], [(1, 1)], ["Jazz"]
        m["covr"] = [MP4Cover(png, imageformat=MP4Cover.FORMAT_PNG)]
        m["\xa9lyr"] = ["Letra do " + title]
        m["cpil"] = False
        m.save()
        expect(str(f.relative_to(LIB)), title=title, artists=["Trio Garoa"], albumArtist="Trio Garoa", album="Café Duplo", year=2012,
               track=int(name[:2]), trackTotal=10, disc=1, discTotal=1, genre="Jazz", codec="AAC", duration=length(f), tol=0.08,
               picture=("image/png", len(png)), lyricsStart="Letra do")

    # 14) ALAC
    f = g / "03 Sem Perdas.m4a"
    sh("ffmpeg", "-y", "-i", str(TMP / "t4.wav"), "-c:a", "alac", "-map_metadata", "-1", str(f))
    m = MP4(f)
    m["\xa9nam"], m["\xa9ART"], m["\xa9alb"], m["trkn"] = ["Sem Perdas"], ["Trio Garoa"], ["Café Duplo"], [(3, 10)]
    m["\xa9gen"] = ["Jazz", "Instrumental"]
    m["\xa9ART"], m["aART"] = ["Trio Garoa", "Brisa"], ["Trio Garoa"]
    m.save()
    expect(str(f.relative_to(LIB)), title="Sem Perdas", artists=["Trio Garoa", "Brisa"], genre="Jazz; Instrumental", album="Café Duplo", track=3, codec="ALAC", lossless=True,
           duration=length(f), tol=0.05, picture=None)

    # 15) WAV com LIST INFO e 16) WAV com chunk ID3 + capa
    h = LIB / "Fita Cassete" / "Gravações"
    h.mkdir(parents=True, exist_ok=True)
    f = h / "01 Ensaio.wav"
    sh("ffmpeg", "-y", "-i", str(TMP / "t2.wav"), "-c:a", "pcm_s16le", "-metadata", "title=Ensaio Geral", "-metadata", "artist=Fita Cassete",
       "-metadata", "album=Gravações", "-metadata", "date=2010", "-metadata", "genre=Lo-Fi", "-metadata", "track=1", str(f))
    expect(str(f.relative_to(LIB)), title="Ensaio Geral", artists=["Fita Cassete"], album="Gravações", year=2010, genre="Lo-Fi", track=1,
           codec="WAV", sampleRate=44100, bitsPerSample=16, duration=8.0, tol=0.01, picture=None)
    f = h / "02 Take Dois.wav"
    sh("ffmpeg", "-y", "-i", str(TMP / "t2.wav"), "-c:a", "pcm_s16le", "-map_metadata", "-1", str(f))
    w = WAVE(f)
    w.add_tags()
    w.tags.add(TIT2(encoding=3, text="Take Dois"))
    w.tags.add(TPE1(encoding=3, text="Fita Cassete"))
    w.tags.add(TALB(encoding=3, text="Gravações"))
    w.tags.add(TRCK(encoding=3, text="2"))
    w.tags.add(APIC(encoding=3, mime="image/jpeg", type=3, desc="", data=jpg2))
    w.save()
    expect(str(f.relative_to(LIB)), title="Take Dois", artists=["Fita Cassete"], album="Gravações", track=2, codec="WAV", duration=8.0, tol=0.01,
           picture=("image/jpeg", len(jpg2)))

    # 17) FLAC dentro de Ogg
    f = h / "03 Ogg Flac.oga"
    sh("ffmpeg", "-y", "-i", str(TMP / "t2.wav"), "-c:a", "flac", "-metadata", "title=Ogg Flac", "-metadata", "artist=Fita Cassete", "-f", "ogg", str(f))
    expect(str(f.relative_to(LIB)), title="Ogg Flac", artists=["Fita Cassete"], codec="FLAC", lossless=True, duration=8.0, tol=0.05, picture=None)

    # 18) Título e artista maliciosos (o app deve exibir como texto, nunca como HTML)
    x = LIB / "Testes de Segurança"
    x.mkdir(parents=True, exist_ok=True)
    f = x / "xss.mp3"
    f.write_bytes((TMP / "raw3.mp3").read_bytes())
    t = ID3()
    t.add(TIT2(encoding=3, text='<img src=x onerror="window.__xss=1">'))
    t.add(TPE1(encoding=3, text='"><script>window.__xss=2</script>'))
    t.add(TALB(encoding=3, text="<b>negrito?</b>"))
    t.save(f, v2_version=4)
    expect(str(f.relative_to(LIB)), title='<img src=x onerror="window.__xss=1">', artists=['"><script>window.__xss=2</script>'],
           album="<b>negrito?</b>", codec="MP3", duration=8.0, tol=0.2, picture=None)

    # 19-21) Capas enormes (> 256 KB): força leitura além do cache inicial e, no Ogg,
    # um pacote de comentários espalhado por várias páginas.
    big = TMP / "big.png"
    Image.frombytes("RGB", (640, 640), os.urandom(640 * 640 * 3)).save(big, "PNG")
    bigb = big.read_bytes()
    z = LIB / "Capas Grandes" / "Ruído"
    z.mkdir(parents=True, exist_ok=True)
    f = z / "01 Ruido MP3.mp3"
    f.write_bytes((TMP / "raw3.mp3").read_bytes())
    t = ID3()
    t.add(TIT2(encoding=1, text="Ruído MP3"))
    t.add(TPE1(encoding=1, text="Capas Grandes"))
    t.add(APIC(encoding=1, mime="image/png", type=3, desc="Grande", data=bigb))
    t.save(f, v2_version=3)
    expect(str(f.relative_to(LIB)), title="Ruído MP3", artists=["Capas Grandes"], codec="MP3", duration=8.0, tol=0.2, picture=("image/png", len(bigb)))
    f = z / "02 Ruido FLAC.flac"
    sh("ffmpeg", "-y", "-i", str(TMP / "t4.wav"), "-c:a", "flac", "-map_metadata", "-1", str(f))
    fl = FLAC(f)
    fl["TITLE"], fl["ARTIST"] = "Ruído FLAC", "Capas Grandes"
    pic = Picture()
    pic.type, pic.mime, pic.data = 3, "image/png", bigb
    fl.add_picture(pic)
    fl.save()
    expect(str(f.relative_to(LIB)), title="Ruído FLAC", artists=["Capas Grandes"], codec="FLAC", duration=length(f), tol=0.01, picture=("image/png", len(bigb)))
    f = z / "03 Ruido OGG.ogg"
    sh("ffmpeg", "-y", "-i", str(TMP / "t2.wav"), "-c:a", "libvorbis", "-q:a", "2", "-map_metadata", "-1", str(f))
    o = OggVorbis(f)
    o["TITLE"], o["ARTIST"] = "Ruído OGG", "Capas Grandes"
    pic = Picture()
    pic.type, pic.mime, pic.data = 3, "image/png", bigb
    o["METADATA_BLOCK_PICTURE"] = [base64.b64encode(pic.write()).decode("ascii")]
    o.save()
    expect(str(f.relative_to(LIB)), title="Ruído OGG", artists=["Capas Grandes"], codec="Vorbis", duration=length(f), tol=0.05, picture=("image/png", len(bigb)))

    (OUT / "expected.json").write_text(json.dumps(EXPECTED, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{len(EXPECTED)} arquivos em {LIB}")


if __name__ == "__main__":
    main()
