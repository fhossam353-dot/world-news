package com.worldnews.app;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * بيجهز نص الخبر للقراءة: أرقام بالحروف، جمل قصيرة، تشكيل، وبعدها أصوات.
 * قواعد النطق منقولة من مشروع voca-arabic (Apache-2.0)، وجداول التشكيل من CATT (Apache-2.0).
 * جافا صافي من غير أندرويد، عشان يتجرب لوحده.
 */
final class SpokenArabic {
    private SpokenArabic() {
    }

    /** جزء بين علامتين ترقيم، والعلامة اللي بعده. */
    static final class Phrase {
        final String text;
        final char mark;

        Phrase(String text, char mark) {
            this.text = text;
            this.mark = mark;
        }
    }

    /** اللي نموذج الصوت بياخده. */
    static final class Sounds {
        final long[] ids;
        final long[] stress;

        Sounds(long[] ids, long[] stress) {
            this.ids = ids;
            this.stress = stress;
        }
    }

    /* ---------- الأرقام والاختصارات ---------- */

    private static final String[] ONES = {"صفر", "واحد", "اثنان", "ثلاثة", "أربعة", "خمسة", "ستة", "سبعة", "ثمانية", "تسعة"};
    private static final String[] TEENS = {"عشرة", "أحد عشر", "اثنا عشر", "ثلاثة عشر", "أربعة عشر", "خمسة عشر", "ستة عشر", "سبعة عشر", "ثمانية عشر", "تسعة عشر"};
    private static final String[] TENS = {"", "", "عشرون", "ثلاثون", "أربعون", "خمسون", "ستون", "سبعون", "ثمانون", "تسعون"};
    private static final String[] HUNDREDS = {"", "مائة", "مئتان", "ثلاثمائة", "أربعمائة", "خمسمائة", "ستمائة", "سبعمائة", "ثمانمائة", "تسعمائة"};
    private static final long[] SCALES = {1000000000L, 1000000L, 1000L};
    private static final String[][] SCALE_NAMES = {{"مليار", "ملياران", "مليارات"}, {"مليون", "مليونان", "ملايين"}, {"ألف", "ألفان", "آلاف"}};
    private static final Pattern NUMBER = Pattern.compile("(?<![\\d.])(-?)(\\d{1,3}(?:[,٬]\\d{3})+|\\d+)(?:[.٫](\\d+))?(\\s*[%٪])?");
    private static final String[] LETTER_NAMES = {"إيه", "بي", "سي", "دي", "إي", "إف", "جي", "إتش", "آي", "جيه", "كيه", "إل", "إم", "إن", "أو", "بي", "كيو", "آر", "إس", "تي", "يو", "في", "دبليو", "إكس", "واي", "زد"};

    private static final String[] MONTHS = {"يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"};
    private static final String[] HOURS = {"الواحدة", "الثانية", "الثالثة", "الرابعة", "الخامسة", "السادسة", "السابعة", "الثامنة", "التاسعة", "العاشرة", "الحادية عشرة", "الثانية عشرة"};
    private static final Pattern DATE = Pattern.compile("(?<!\\d)(\\d{1,2})[/-](\\d{1,2})[/-](\\d{4})(?!\\d)");
    private static final Pattern HOUR = Pattern.compile("(?<=الساعة )(\\d{1,2})(?::(\\d{2}))?(?![\\d.,])");
    // المؤنث بيتعد بمذكر: ثلاث سنوات، بس ثلاثة أيام
    private static final Pattern FEMALE = Pattern.compile("(?<![\\u0621-\\u064A])(ثلاث|أربع|خمس|ست|سبع|ثماني|تسع|عشر)ة (?=(?:سنوات|ساعات|دقائق|ثوان|ثواني|مرات|دول|مدن|شركات|سيارات|طائرات|غارات|مباريات|نساء|فتيات|طالبات|غرف|محافظات|ولايات|جهات|مؤسسات|مدارس|جامعات|قرى|نقاط|مناطق|حالات|جولات|عمليات|محطات|قنوات|كلمات|صور|مراحل|سفن|قنابل|رحلات|بطولات|لغات)(?![\\u0621-\\u064A]))");

    private static String hour(Matcher m) {
        int hour = Integer.parseInt(m.group(1));
        if (hour < 1 || hour > 12) return m.group();
        String minutes = m.group(2) == null ? "00" : m.group(2);
        String rest = minutes.equals("00") ? "" : minutes.equals("30") ? " والنصف" : minutes.equals("15") ? " والربع" : " و" + Integer.parseInt(minutes) + " دقيقة";
        return HOURS[hour - 1] + rest;
    }

    private static String date(Matcher m) {
        int month = Integer.parseInt(m.group(2));
        return month < 1 || month > 12 ? m.group() : m.group(1) + " " + MONTHS[month - 1] + " " + m.group(3);
    }

    private static String below1000(int n) {
        List<String> parts = new ArrayList<>();
        if (n >= 100) parts.add(HUNDREDS[n / 100]);
        int rest = n % 100;
        if (rest >= 20) parts.add(rest % 10 > 0 ? ONES[rest % 10] + " و" + TENS[rest / 10] : TENS[rest / 10]);
        else if (rest >= 10) parts.add(TEENS[rest - 10]);
        else if (rest > 0) parts.add(ONES[rest]);
        return String.join(" و", parts);
    }

    private static String digits(String number) {
        StringBuilder out = new StringBuilder();
        for (char c : number.toCharArray()) out.append(out.length() > 0 ? " " : "").append(ONES[c - '0']);
        return out.toString();
    }

    static String numberWords(String number) {
        if (number.length() > 12) return digits(number);
        long left = Long.parseLong(number);
        if (left == 0) return ONES[0];
        List<String> parts = new ArrayList<>();
        for (int i = 0; i < SCALES.length; i++) {
            int k = (int) (left / SCALES[i]);
            left %= SCALES[i];
            if (k == 1) parts.add(SCALE_NAMES[i][0]);
            else if (k == 2) parts.add(SCALE_NAMES[i][1]);
            else if (k > 2) parts.add(below1000(k) + " " + SCALE_NAMES[i][k <= 10 ? 2 : 0]);
        }
        if (left > 0) parts.add(below1000((int) left));
        return String.join(" و", parts);
    }

    static String prepare(String text) {
        String s = Normalizer.normalize(text, Normalizer.Form.NFKC).replace("\u0640", "");
        StringBuilder plain = new StringBuilder();
        for (char c : s.toCharArray()) {
            if (c >= '٠' && c <= '٩') c = (char) (c - '٠' + '0');
            else if (c >= '۰' && c <= '۹') c = (char) (c - '۰' + '0');
            else if (c == 'پ') c = 'ب';
            else if (c == 'ڤ') c = 'ف';
            else if (c == 'چ' || c == 'گ') c = 'ج';
            else if (c == 'ی') c = 'ي';
            else if (c == 'ک') c = 'ك';
            else if (c == '\n') c = '.';
            plain.append(c);
        }
        s = replace(replace(plain.toString(), DATE, SpokenArabic::date), HOUR, SpokenArabic::hour)
                .replaceAll("\\$\\s?(\\d[\\d.,]*\\d|\\d)((?: (?:ألف|مليون|مليار|تريليون)(?![\\u0621-\\u064A]))?)", "$1$2 دولار")
                .replaceAll("(?<=\\d)\\s?\\$", " دولار")
                .replaceAll("(?<=\\d) ?كم(?![\\u0621-\\u064A])", " كيلومتر")
                .replaceAll("(?<=\\d):(?=\\d)", " و")
                .replaceAll("(?<=\\d)[/–-](?=\\d)", " ");
        s = replace(s, NUMBER, m -> {
            String out = numberWords(m.group(2).replaceAll("[,٬]", ""));
            if (m.group(3) != null) out += " فاصلة " + (m.group(3).startsWith("0") ? digits(m.group(3)) : numberWords(m.group(3)));
            if (!m.group(1).isEmpty()) out = "سالب " + out;
            return " " + out + (m.group(4) != null ? " في المائة " : " ");
        });
        // BBC و FBI بتتنطق بحروفها، وباقي الكلام الأجنبي بيتشال
        s = replace(s, Pattern.compile("\\b[A-Z]{2,5}\\b"), m -> {
            StringBuilder out = new StringBuilder(" ");
            for (char c : m.group().toCharArray()) out.append(LETTER_NAMES[c - 'A']).append(' ');
            return out.toString();
        });
        s = s.replaceAll("[\"'«»“”‘’()\\[\\]{}<>*_~`|]", " ").replaceAll("\\s+[-–—]+\\s+", "، ").replaceAll("[-–—/]", " ");
        // "تشكيل والأرقام و 30": الواو تلزق في اللي بعدها
        s = s.replaceAll("(?<=\\s)و\\s+(?=[\\u0621-\\u064A])", "و").replaceAll("\\s+", " ").trim();
        return FEMALE.matcher(s).replaceAll("$1 ");
    }

    private interface Change {
        String of(Matcher m);
    }

    private static String replace(String s, Pattern pattern, Change change) {
        Matcher m = pattern.matcher(s);
        StringBuffer out = new StringBuffer();
        while (m.find()) m.appendReplacement(out, Matcher.quoteReplacement(change.of(m)));
        return m.appendTail(out).toString();
    }

    /* ---------- التقسيم ---------- */

    private static final String PAUSES = "،,.؟?!:;؛…";
    private static final int LONGEST = 110;
    private static final int UNIT = 190;

    static String clean(String text) {
        return text.replaceAll("[\\u064B-\\u0652\\u0670]", "").replaceAll("[^\\u0621-\\u063A\\u0641-\\u064A ]", " ").replaceAll("\\s+", " ").trim();
    }

    static List<Phrase> phrases(String prepared) {
        List<Phrase> out = new ArrayList<>();
        int from = 0;
        for (int i = 0; i <= prepared.length(); i++) {
            boolean end = i == prepared.length();
            if (!end && PAUSES.indexOf(prepared.charAt(i)) < 0) continue;
            String text = clean(prepared.substring(from, i));
            char mark = end ? '.' : prepared.charAt(i);
            from = i + 1;
            if (text.isEmpty()) continue;
            // كلام كتير من غير ترقيم: بيتقسم عند واو أو حرف جر
            List<String> pieces = pieces(text, LONGEST);
            for (int k = 0; k < pieces.size(); k++) out.add(new Phrase(pieces.get(k), k == pieces.size() - 1 ? mark : '،'));
        }
        return out;
    }

    private static final List<String> LINKS = Arrays.asList("في", "من", "إلى", "على", "عن", "مع", "بعد", "قبل", "خلال", "التي", "الذي", "حيث", "بينما", "لكن", "أن", "إن", "ضد", "حتى", "منذ", "بسبب");

    private static final List<String> COUNTS = new ArrayList<>();

    static {
        for (String[] list : new String[][] {ONES, TENS, HUNDREDS, {"أحد", "اثنا", "عشرة", "ألف", "ألفان", "مليون", "مليونان", "مليار", "ملياران"}}) COUNTS.addAll(Arrays.asList(list));
    }

    /** "وعشرون" في "سبعة وعشرون": مينفعش تتفصل عن اللي قبلها. */
    private static boolean inNumber(String word) {
        return word.startsWith("و") && COUNTS.contains(word.substring(1));
    }

    static List<String> pieces(String text, int most) {
        List<String> out = new ArrayList<>();
        String[] words = text.split(" ");
        StringBuilder line = new StringBuilder();
        int cut = -1;
        List<String> now = new ArrayList<>();
        for (String word : words) {
            if (line.length() + word.length() > most && now.size() > 3) {
                int at = cut > 2 ? cut : now.size();
                while (at > 3 && inNumber(at < now.size() ? now.get(at) : word)) at--;
                out.add(String.join(" ", now.subList(0, at)));
                now = new ArrayList<>(now.subList(at, now.size()));
                line = new StringBuilder(String.join(" ", now));
                cut = -1;
            }
            if (line.length() > most / 2 && (LINKS.contains(word) || (word.length() > 3 && word.startsWith("و") && !inNumber(word)))) cut = now.size();
            now.add(word);
            line.append(line.length() > 0 ? " " : "").append(word);
        }
        if (!now.isEmpty()) out.add(String.join(" ", now));
        return out;
    }

    /** كل مجموعة بتتنطق مع بعض: لحد آخر الجملة أو لحد طول معين، وأول واحدة أقصر عشان الصوت يبدأ بسرعة. */
    static List<List<Phrase>> units(String text) {
        List<List<Phrase>> out = new ArrayList<>();
        List<Phrase> now = new ArrayList<>();
        int size = 0;
        for (Phrase phrase : phrases(prepare(text))) {
            int most = out.isEmpty() ? LONGEST : UNIT;
            if (!now.isEmpty() && size + phrase.text.length() > most) {
                out.add(now);
                now = new ArrayList<>();
                size = 0;
            }
            now.add(phrase);
            size += phrase.text.length();
            if (".؟?!…".indexOf(phrase.mark) >= 0) {
                out.add(now);
                now = new ArrayList<>();
                size = 0;
            }
        }
        if (!now.isEmpty()) out.add(now);
        return out;
    }

    /* ---------- جداول التشكيل (CATT) ---------- */

    static final int SPACE = 3;
    static final int NO_MARK = 3;
    private static final String LETTERS = " شؤءذإأاضعحصطىظبدفغهجكلمنةقرستثوخيزآئ";
    private static final String[] MARKS = {"", "", "", "", "ُّ", "ٌّ", "َّ", "ًّ", "ِّ", "ٍّ", "ً", "ٍ", "ٌ", "َ", "ِ", "ْ", "ُ", "ّ"};
    static final int MARK_COUNT = MARKS.length;

    /** أرقام الحروف بالبداية والنهاية. النص لازم يكون طالع من clean. */
    static long[] letters(String text) {
        long[] out = new long[text.length() + 2];
        out[0] = 1;
        for (int i = 0; i < text.length(); i++) out[i + 1] = Math.max(0, LETTERS.indexOf(text.charAt(i))) + 3;
        out[out.length - 1] = 2;
        return out;
    }

    static String withMarks(String text, long[] marks) {
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < text.length(); i++) out.append(text.charAt(i)).append(text.charAt(i) == ' ' ? "" : MARKS[(int) marks[i + 1]]);
        return out.toString();
    }

    /* ---------- من حروف لأصوات ---------- */

    private static final char FATHA = 'َ', DAMMA = 'ُ', KASRA = 'ِ', SUKUN = 'ْ', SHADDA = 'ّ', FATHATAN = 'ً', DAMMATAN = 'ٌ', KASRATAN = 'ٍ', DAGGER = 'ٰ';
    private static final String ALL_MARKS = "" + FATHA + DAMMA + KASRA + SUKUN + SHADDA + FATHATAN + DAMMATAN + KASRATAN + DAGGER;
    private static final String SHORTS = "" + FATHA + DAMMA + KASRA;
    private static final String TANWEEN = "" + FATHATAN + DAMMATAN + KASRATAN;
    private static final String[] SHORT_SOUNDS = {"a", "u", "i"};
    private static final String SUN = "تثدذرزسشصضطظلن";
    private static final List<String> EMPHATIC = Arrays.asList("sˤ", "dˤ", "tˤ", "ðˤ", "q", "lˤ");
    private static final List<String> BACKING = Arrays.asList("x", "ɣ", "r");
    private static final List<String> LONG = Arrays.asList("aː", "iː", "uː", "ɑː");
    private static final List<String> SHORT = Arrays.asList("a", "i", "u", "ɑ");
    // نفس ترتيب model.json
    private static final List<String> SYMBOLS = Arrays.asList(
            "<pad>", "<bos>", "<eos>", "<sp>", "<unk>", ",", ".", "?", "!", ";", ":", "…",
            "b", "d", "dʒ", "dˤ", "f", "h", "j", "k", "l", "lˤ", "m", "n", "q", "r", "s", "sˤ", "t", "tˤ", "w", "x", "z",
            "ð", "ðˤ", "ħ", "ɣ", "ʃ", "ʔ", "ʕ", "θ", "a", "i", "u", "aː", "iː", "uː", "ɑ", "ɑː");
    private static final Map<Character, String> CONSONANTS = new HashMap<>();
    private static final Map<String, String> SPECIAL = new HashMap<>();

    static {
        String[] sounds = "ʔ ʔ ʔ ʔ ʔ b t θ dʒ ħ x d ð r z s ʃ sˤ dˤ tˤ ðˤ ʕ ɣ f q k l m n h w j t".split(" ");
        String letters = "ءأإؤئبتثجحخدذرزسشصضطظعغفقكلمنهوية";
        for (int i = 0; i < letters.length(); i++) CONSONANTS.put(letters.charAt(i), sounds[i]);
        String[] words = {
                "هذا", "haːðaː", "هذه", "haːðihi", "هذان", "haːðaːni", "هذين", "haːðajni", "هؤلاء", "haːʔulaːʔi", "ذلك", "ðaːlika", "ذلكم", "ðaːlikum", "تلك", "tilka",
                "لكن", "laːkin", "لكنه", "laːkinnahu", "لكنها", "laːkinnahaː", "لكنني", "laːkinnaniː", "لكني", "laːkinniː", "أولئك", "ʔulaːʔika", "هكذا", "haːkaðaː",
                "الله", "ʔallˤaːh", "والله", "wallˤaːhi", "بالله", "billaːhi", "لله", "lillaːhi", "الرحمن", "ʔarraħmaːn", "إله", "ʔilaːh", "طه", "tˤaːhaː", "داود", "daːwuːd", "عمرو", "ʕamr", "مئة", "miʔa", "مائة", "miʔa"};
        for (int i = 0; i < words.length; i += 2) SPECIAL.put(words[i], words[i + 1]);
    }

    private static final Pattern SOUND = Pattern.compile("dʒ|sˤ|dˤ|tˤ|ðˤ|lˤ|[a-zʔʕħθðʃɣ]ː?");

    /** صوت واحد، وopen معناها حركة إعراب بتتأثر بالكلمة اللي بعدها. */
    private static final class Sound {
        final String name;
        final boolean open;

        Sound(String name, boolean open) {
            this.name = name;
            this.open = open;
        }
    }

    private static final class Letter {
        final char c;
        String marks = "";

        Letter(char c) {
            this.c = c;
        }

        boolean has(char mark) {
            return marks.indexOf(mark) >= 0;
        }

        /** أول حركة من المجموعة، أو -1. */
        int first(String group) {
            for (int i = 0; i < group.length(); i++) if (has(group.charAt(i))) return i;
            return -1;
        }
    }

    private static final class Word {
        final List<Sound> sounds = new ArrayList<>();
        boolean joins; // بتبدأ بهمزة وصل

        void add(String name) {
            sounds.add(new Sound(name, false));
        }

        String last() {
            return sounds.isEmpty() ? "" : sounds.get(sounds.size() - 1).name;
        }

        void last(String name) {
            sounds.set(sounds.size() - 1, new Sound(name, false));
        }
    }

    private static boolean isVowel(String sound) {
        return SHORT.contains(sound) || LONG.contains(sound);
    }

    private static boolean isOpenA(String sound) {
        return sound.equals("a") || sound.equals("ɑ");
    }

    private static String bare(String word) {
        StringBuilder out = new StringBuilder();
        for (char c : word.toCharArray()) if (ALL_MARKS.indexOf(c) < 0) out.append(c);
        return out.toString();
    }

    private static Word special(String bare, String said, boolean first, boolean last) {
        Word out = new Word();
        List<String> names = new ArrayList<>();
        Matcher m = SOUND.matcher(said);
        while (m.find()) names.add(m.group());
        out.joins = bare.startsWith("ال");
        if (out.joins && !first && names.size() >= 2) names = names.subList(2, names.size());
        boolean open = !last && "aiu".indexOf(said.charAt(said.length() - 1)) >= 0 && names.size() > 1;
        for (int i = 0; i < names.size(); i++) out.sounds.add(new Sound(names.get(i), open && i == names.size() - 1));
        return out;
    }

    private static Word word(String text, boolean first, boolean last) {
        String bare = bare(text);
        String said = SPECIAL.get(bare);
        if (said != null) return special(bare, said, first, last);
        List<Letter> all = new ArrayList<>();
        for (char c : text.toCharArray()) {
            if (ALL_MARKS.indexOf(c) >= 0) {
                if (!all.isEmpty()) all.get(all.size() - 1).marks += c;
            } else if ((c >= '\u0621' && c <= '\u064A') || c == 'ٱ') {
                all.add(new Letter(c));
            }
        }
        Word out = new Word();
        int n = all.size();
        if (n == 0) return out;
        int i = 0;

        Letter prefix = null;
        if (n > 2 && "وفبك".indexOf(all.get(0).c) >= 0 && all.get(1).c == 'ا' && all.get(2).c == 'ل') {
            prefix = all.get(0);
            i = 1;
        }
        boolean toThe = i == 0 && n > 2 && all.get(0).c == 'ل' && all.get(1).c == 'ل' && !all.get(0).has(SUKUN);
        if (prefix != null) {
            int hit = prefix.first(SHORTS);
            out.add(CONSONANTS.get(prefix.c));
            out.add(hit >= 0 ? SHORT_SOUNDS[hit] : prefix.c == 'ب' ? "i" : "a");
        }
        if (toThe) {
            out.add("l");
            out.add("i");
            char next = all.get(2).c;
            i = 2;
            if (SUN.indexOf(next) >= 0 && next != 'ل') {
                if (!all.get(2).has(SHADDA)) all.get(2).marks += SHADDA;
            } else {
                out.add("l");
            }
        } else if (i < n - 1 && (all.get(i).c == 'ا' || all.get(i).c == 'ٱ') && all.get(i + 1).c == 'ل') {
            char next = i + 2 < n ? all.get(i + 2).c : ' ';
            if (prefix == null) {
                out.joins = true;
                if (first) {
                    out.add("ʔ");
                    out.add("a");
                }
            }
            i++;
            if (SUN.indexOf(next) >= 0) {
                i++;
                if (all.get(i).c != 'ل' && !all.get(i).has(SHADDA)) all.get(i).marks += SHADDA;
            } else {
                out.add("l");
                i++;
            }
        } else if (i == 0 && (all.get(0).c == 'ا' || all.get(0).c == 'ٱ')) {
            out.joins = true;
            int hit = all.get(0).first(SHORTS);
            if (first) {
                out.add("ʔ");
                out.add(hit >= 0 ? SHORT_SOUNDS[hit] : "i");
            }
            i = 1;
        }

        for (; i < n; i++) {
            Letter letter = all.get(i);
            char c = letter.c;
            boolean end = i == n - 1;
            String before = out.last();
            if (c == 'ا') {
                if (isOpenA(before)) out.last("aː");
                else if (!(end && n > 1 && all.get(i - 1).c == 'و') && !(i > 0 && all.get(i - 1).has(FATHATAN))) out.add("aː");
                continue;
            }
            if (c == 'آ') {
                out.add("ʔ");
                out.add("aː");
                continue;
            }
            if (c == 'ى') {
                if (isOpenA(before)) out.last("aː");
                else if (before.equals("i")) out.last("iː");
                else out.add("aː");
                continue;
            }
            if ((c == 'و' || c == 'ي') && letter.first(SHORTS + TANWEEN + SHADDA) < 0) {
                String brief = c == 'و' ? "u" : "i";
                if (before.equals(brief)) {
                    out.last(brief + "ː");
                    continue;
                }
                if (isOpenA(before) && letter.has(SUKUN)) {
                    out.add(CONSONANTS.get(c));
                    continue;
                }
                if (letter.marks.isEmpty() && !isVowel(before)) {
                    out.add(brief + "ː");
                    continue;
                }
            }
            if (c == 'ة' && last) continue;
            String sound = CONSONANTS.get(c);
            if (sound == null) continue;
            out.add(sound);
            int vowel = letter.first(SHORTS);
            int tanween = letter.first(TANWEEN);
            if ((c == 'أ' || c == 'إ') && vowel < 0 && tanween < 0 && !letter.has(SUKUN) && !end && "اوي".indexOf(all.get(i + 1).c) < 0) vowel = c == 'إ' ? 2 : 0;
            if (letter.has(SHADDA)) out.add(sound);
            if (letter.has(DAGGER)) out.add("aː");
            if (tanween >= 0) {
                if (!last) {
                    out.sounds.add(new Sound(SHORT_SOUNDS[tanween], true));
                    out.sounds.add(new Sound("n", true));
                } else if (tanween == 0 && c != 'ة') {
                    out.add("aː");
                }
            } else if (vowel >= 0 && !(end && last)) {
                out.sounds.add(new Sound(SHORT_SOUNDS[vowel], end));
            }
        }
        return out;
    }

    private static List<String> emphasis(List<Sound> sounds) {
        List<String> out = new ArrayList<>();
        for (Sound s : sounds) out.add(s.name);
        for (int k = 0; k < out.size(); k++) {
            String p = out.get(k);
            if (!p.equals("a") && !p.equals("aː")) continue;
            String before = k > 0 ? out.get(k - 1) : "";
            String after = k + 1 < out.size() ? out.get(k + 1) : "";
            if (EMPHATIC.contains(before) || BACKING.contains(before) || EMPHATIC.contains(after)) out.set(k, p.equals("a") ? "ɑ" : "ɑː");
        }
        return out;
    }

    /** مكان النبرة في الكلمة، أو -1. */
    private static int stress(List<String> sounds) {
        List<int[]> syllables = new ArrayList<>();
        List<Integer> vowels = new ArrayList<>();
        for (int k = 0; k < sounds.size(); k++) if (isVowel(sounds.get(k))) vowels.add(k);
        for (int j = 0; j < vowels.size(); j++) {
            int k = vowels.get(j);
            int coda = Math.max(0, j + 1 < vowels.size() ? vowels.get(j + 1) - k - 2 : sounds.size() - k - 1);
            int length = LONG.contains(sounds.get(k)) ? 1 : 0;
            syllables.add(new int[] {k, length + coda == 0 ? 1 : length + coda == 1 ? 2 : 3});
        }
        int n = syllables.size();
        if (n == 0) return -1;
        if (n == 1 || syllables.get(n - 1)[1] == 3) return syllables.get(n - 1)[0];
        if (n == 2 || syllables.get(n - 2)[1] >= 2) return syllables.get(n - 2)[0];
        return syllables.get(n - 3)[0];
    }

    private static final List<String> THEM = Arrays.asList("هم", "أنتم", "لكم", "عليهم", "بكم", "منهم");

    /** marked: كل جزء بعد التشكيل، وبنفس ترتيب phrases. بيرجع null لو مفيش حاجة تتنطق. */
    static Sounds sounds(List<Phrase> phrases, List<String> marked) {
        List<String> symbols = new ArrayList<>();
        List<Integer> stress = new ArrayList<>();
        symbols.add("<bos>");
        stress.add(0);
        boolean any = false;
        for (int p = 0; p < phrases.size(); p++) {
            String[] texts = marked.get(p).trim().split("\\s+");
            List<Word> words = new ArrayList<>();
            for (int j = 0; j < texts.length; j++) words.add(word(texts[j], j == 0, j == texts.length - 1));
            for (int j = 1; j < words.size(); j++) {
                Word before = words.get(j - 1);
                if (!words.get(j).joins || before.sounds.isEmpty()) continue;
                String end = before.last();
                if (LONG.contains(end)) before.last(SHORT.get(LONG.indexOf(end)));
                else if (!isVowel(end)) before.add(THEM.contains(bare(texts[j - 1])) ? "u" : bare(texts[j - 1]).equals("من") ? "a" : "i");
                if (bare(texts[j]).equals("الله") && before.last().equals("i")) {
                    List<Sound> soft = words.get(j).sounds;
                    for (int k = 0; k < soft.size(); k++) if (soft.get(k).name.equals("lˤ")) soft.set(k, new Sound("l", false));
                }
            }
            boolean opened = false;
            for (Word word : words) {
                if (word.sounds.isEmpty()) continue;
                List<String> names = emphasis(word.sounds);
                int loud = stress(names);
                if (opened) {
                    symbols.add("<sp>");
                    stress.add(0);
                }
                for (int k = 0; k < names.size(); k++) {
                    symbols.add(names.get(k));
                    stress.add(k == loud ? 1 : 0);
                }
                opened = any = true;
            }
            if (!opened) continue;
            symbols.add(mark(phrases.get(p).mark));
            stress.add(0);
        }
        if (!any) return null;
        symbols.add("<eos>");
        stress.add(0);
        long[] ids = new long[symbols.size()];
        long[] loud = new long[symbols.size()];
        for (int i = 0; i < ids.length; i++) {
            ids[i] = Math.max(0, SYMBOLS.indexOf(symbols.get(i)));
            loud[i] = stress.get(i);
        }
        return new Sounds(ids, loud);
    }

    private static String mark(char c) {
        if (c == '،' || c == ',') return ",";
        if (c == '؟' || c == '?') return "?";
        if (c == '؛' || c == ';') return ";";
        return "!:…".indexOf(c) >= 0 ? String.valueOf(c) : ".";
    }

    static String show(Sounds sounds) {
        StringBuilder out = new StringBuilder();
        for (long id : sounds.ids) out.append(SYMBOLS.get((int) id)).append(' ');
        return out.toString().trim();
    }
}
