package io.github.halgazark.trilha.player;

import com.google.zxing.BinaryBitmap;
import com.google.zxing.DecodeHintType;
import com.google.zxing.PlanarYUVLuminanceSource;
import com.google.zxing.ReaderException;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;

import java.util.EnumMap;
import java.util.Map;

/** Lê o QR code de um quadro da câmera em tons de cinza (um byte por ponto). */
final class Leitor {
    private Leitor() {
    }

    /** O texto do código, ou "" se não há um código legível no quadro. */
    static String le(byte[] luz, int w, int h) {
        if (w <= 0 || h <= 0 || luz.length < (long) w * h) return "";
        Map<DecodeHintType, Object> dicas = new EnumMap<>(DecodeHintType.class);
        dicas.put(DecodeHintType.TRY_HARDER, true);
        dicas.put(DecodeHintType.CHARACTER_SET, "UTF-8");
        try {
            PlanarYUVLuminanceSource quadro = new PlanarYUVLuminanceSource(luz, w, h, 0, 0, w, h, false);
            return new QRCodeReader().decode(new BinaryBitmap(new HybridBinarizer(quadro)), dicas).getText();
        } catch (ReaderException | RuntimeException e) {
            return "";
        }
    }
}
