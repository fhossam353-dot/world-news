package com.worldnews.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.List;
import java.util.stream.Collectors;

public class SpokenArabicTest {
    /** النص زي ما هيتنطق: كل وحدة بين قوسين، ومعاها علاماتها. */
    private static String said(String text) {
        return SpokenArabic.units(text).stream()
                .map(unit -> unit.stream().map(phrase -> phrase.text + phrase.mark).collect(Collectors.joining(" ", "[", "]")))
                .collect(Collectors.joining());
    }

    @Test
    public void readsNumbersAsWords() {
        assertEquals("[ارتفع الذهب اثنان فاصلة خمسة في المائة.]", said("ارتفع الذهب 2.5%"));
        assertEquals("[بتكلفة مائة وخمسون مليون دولار.]", said("بتكلفة $150 مليون"));
        assertEquals("[شاركت خمس دول وسبعة أشخاص.]", said("شاركت 5 دول و7 أشخاص"));
        assertEquals("[بلغ العدد أربعة آلاف وثلاثمائة وخمسون.]", said("بلغ العدد 4,350"));
    }

    @Test
    public void readsTimesAndDates() {
        assertEquals("[يبدأ الساعة العاشرة والنصف صباحا.]", said("يبدأ الساعة 10:30 صباحاً"));
        assertEquals("[يوم واحد مايو ألفان وسبعة وعشرون.]", said("يوم 1/5/2027"));
    }

    @Test
    public void stopsWhereTheSentenceStops() {
        assertEquals("[ماذا بعد؟][لا أحد يعلم!]", said("ماذا بعد؟ لا أحد يعلم!"));
        assertEquals("", said("Hello world only"));
    }

    @Test
    public void keepsLongSentencesShortEnoughForTheVoice() {
        String text = "الوزير قال إن المدينة الجديدة سوف توفر فرص العمل للشباب ".repeat(12);
        for (List<SpokenArabic.Phrase> unit : SpokenArabic.units(text)) {
            assertTrue(unit.stream().mapToInt(phrase -> phrase.text.length()).sum() < 260);
        }
    }

    @Test
    public void turnsMarkedWordsIntoSounds() {
        List<SpokenArabic.Phrase> one = List.of(new SpokenArabic.Phrase("مصر", '.'));
        assertEquals("<bos> m i sˤ r . <eos>", SpokenArabic.show(SpokenArabic.sounds(one, List.of("مِصْر"))));
        assertNull(SpokenArabic.sounds(one, List.of("")));
    }
}
