from dataclasses import dataclass


@dataclass(frozen=True)
class Language:
    name: str     # for prompts
    sarvam: str   # Sarvam language code
    voice: str    # Bulbul v4 Flash speaker


LANGUAGES = {
    "hi": Language("Hindi", "hi-IN", "ritu_hi_medical"),
    "kn": Language("Kannada", "kn-IN", "sahana_kn_customer"),
    "ta": Language("Tamil", "ta-IN", "thenmozhi_ta_customer"),
    "te": Language("Telugu", "te-IN", "pooja_te_conversation"),
    "ml": Language("Malayalam", "ml-IN", "anagha_ml_companion"),
    "mr": Language("Marathi", "mr-IN", "ishita_mr_conversational"),
    "bn": Language("Bengali", "bn-IN", "roopa_bn_conversational"),
    "gu": Language("Gujarati", "gu-IN", "pooja_gu_conversational"),
    "pa": Language("Punjabi", "pa-IN", "harpreet_pa_narration"),
    "od": Language("Odia", "od-IN", "snigdha_or_customer"),
    "en": Language("English", "en-IN", "ritu_en_medical"),
}
