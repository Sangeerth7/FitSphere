"""Health-screening constraint rules shared by workout and diet generators."""

WORKOUT_SUBSTITUTION_RULES = [
    {
        "keywords": ("knee", "acl", "meniscus", "patella"),
        "avoid_moves": (
            "squat",
            "lunge",
            "leg press",
            "leg extension",
            "step-up",
            "wall sit",
            "jump",
            "burpee",
            "high knees",
        ),
        "replacements": {
            "barbell squat": ("Glute Bridge", "Low-knee posterior-chain drive"),
            "barbell back squat": ("Glute Bridge", "Low-knee posterior-chain drive"),
            "goblet squat": ("Glute Bridge", "Low-knee posterior-chain drive"),
            "leg press": ("Romanian Deadlift", "Hip-hinge leg work"),
            "walking lunges": ("Seated Leg Curl", "Controlled low-impact stability"),
            "leg extension": ("Seated Leg Curl", "Hamstring-first knee protection"),
            "jumping jacks": ("Seated Shadow Boxing", "Knee-friendly upper cardio"),
            "high knees": ("Standing March", "Low-impact cardio pacing"),
            "burpees (controlled)": ("Mountain Climbers (Slow)", "Knee-sparing conditioning"),
        },
        "fallback": ("Glute Bridge", "Low-impact lower-body strength"),
        "note": "Knee-friendly adaptation from health screening",
    },
    {
        "keywords": ("back", "spine", "lumbar", "disc", "sciatica"),
        "avoid_moves": (
            "barbell squat",
            "barbell back squat",
            "barbell bent-over row",
            "barbell row",
            "romanian deadlift",
            "deadlift",
        ),
        "replacements": {
            "barbell squat": ("Leg Press", "Spine-supported lower-body work"),
            "barbell back squat": ("Leg Press", "Spine-supported lower-body work"),
            "barbell bent-over row": ("Seated Cable Row", "Supported mid-back pulling"),
            "barbell row": ("Seated Cable Row", "Supported mid-back pulling"),
            "romanian deadlift": ("Seated Leg Curl", "Spine-neutral hamstring work"),
            "deadlift": ("Glute Bridge", "Floor-supported posterior chain"),
        },
        "fallback": ("Dead Bug", "Spine-neutral core bracing"),
        "note": "Spine-supported adaptation from health screening",
    },
    {
        "keywords": ("shoulder", "rotator", "impingement", "clavicle"),
        "avoid_moves": (
            "standing overhead barbell press",
            "seated overhead press",
            "dumbbell shoulder press",
            "arnold press",
            "chest dips",
            "lateral raises",
            "dumbbell lateral raises",
        ),
        "replacements": {
            "standing overhead barbell press": ("Face Pulls", "Scapular health and rear delts"),
            "seated overhead press": ("Face Pulls", "Scapular health and rear delts"),
            "dumbbell shoulder press": ("Cable Lateral Slide", "Pain-range shoulder control"),
            "arnold press": ("Reverse Pec Deck", "Posterior-shoulder stability"),
            "chest dips": ("Cable Chest Fly", "Controlled mid-range chest work"),
            "lateral raises": ("Face Pulls", "Rotator-cuff friendly delts"),
            "dumbbell lateral raises": ("Face Pulls", "Rotator-cuff friendly delts"),
        },
        "fallback": ("Face Pulls", "Rotator-cuff stability"),
        "note": "Shoulder-safe range from health screening",
    },
    {
        "keywords": ("wrist", "carpal", "elbow", "tendon"),
        "avoid_moves": (
            "barbell bench press",
            "barbell bicep curl",
            "skull crushers",
            "preacher curl",
        ),
        "replacements": {
            "barbell bench press": ("Pec Deck Fly", "Neutral wrist chest squeeze"),
            "barbell bicep curl": ("Hammer Curl", "Neutral-grip bicep work"),
            "skull crushers": ("Tricep Rope Pushdown", "Low-elbow-strain extension"),
            "preacher curl": ("Hammer Curl", "Neutral forearm alignment"),
        },
        "fallback": ("Pec Deck Fly", "Joint-friendly machine work"),
        "note": "Neutral-grip wrist/elbow swap",
    },
]

CARDIO_MEDICAL_KEYWORDS = ("hypertension", "blood pressure", "heart", "cardiac", "asthma")


def parse_health_text(member):
    """Return combined lowercase screening text plus structured health dict."""
    injuries = (getattr(member, "injuries", "") or "").strip()
    conditions = (getattr(member, "medical_conditions", "") or "").strip()
    medications = (getattr(member, "medications", "") or "").strip()
    combined = " ".join([injuries, conditions, medications]).lower()
    return combined, {
        "injuries": injuries,
        "medical_conditions": conditions,
        "medications": medications,
    }


def apply_workout_health_constraints(exercises, member, default_sets, default_reps, default_rest):
    """Filter or swap contraindicated exercises and scale effort from health screening."""
    combined, raw = parse_health_text(member)
    active_rules = [
        rule
        for rule in WORKOUT_SUBSTITUTION_RULES
        if any(kw in combined for kw in rule["keywords"])
    ]
    needs_pacing = any(kw in combined for kw in CARDIO_MEDICAL_KEYWORDS)

    sets = default_sets
    reps = default_reps
    rest = default_rest
    if active_rules:
        sets = max(2, default_sets - 1)
    if needs_pacing:
        sets = min(sets, 3)
        reps = min(reps, 12)
        rest = max(rest, 90)

    constrained = []
    notes_tags = []
    for item in exercises:
        name = item["name"]
        focus = item["focus"]
        lower_name = name.lower()
        extra_note = ""
        for rule in active_rules:
            if any(avoid in lower_name for avoid in rule["avoid_moves"]):
                replacement = rule["replacements"].get(lower_name, rule["fallback"])
                name, focus = replacement
                extra_note = f" ({rule['note']})"
                if rule["note"] not in notes_tags:
                    notes_tags.append(rule["note"])
                break
        if needs_pacing and "Controlled breathing & pacing" not in notes_tags:
            notes_tags.append("Controlled breathing & pacing")
        if needs_pacing:
            extra_note = f"{extra_note} [Controlled breathing]".strip()

        constrained.append({
            **item,
            "name": name,
            "focus": focus,
            "sets": sets,
            "reps": reps,
            "rest_seconds": rest,
            "extra_note": extra_note,
        })

    screening_summary = ""
    if raw["injuries"] or raw["medical_conditions"] or raw["medications"]:
        parts = []
        if raw["injuries"]:
            parts.append(f"Injuries: {raw['injuries']}")
        if raw["medical_conditions"]:
            parts.append(f"Conditions: {raw['medical_conditions']}")
        if raw["medications"]:
            parts.append(f"Medications: {raw['medications']}")
        screening_summary = " Health screening applied (" + "; ".join(parts) + ")."
    return constrained, screening_summary, notes_tags


def apply_diet_health_constraints(calories, protein_factor, meals, member):
    """Adjust calories, protein ceiling, and foods for medical conditions/medications."""
    combined, raw = parse_health_text(member)
    cautions = []

    if any(kw in combined for kw in ("diabetes", "insulin", "prediabetes", "blood sugar", "pcos")):
        cautions.append("Low-GI carbs & balanced fiber")
        calories = min(calories, 2400)
        meals = [
            (
                mt,
                food.replace("banana", "apple and chia seeds").replace("Banana", "Apple and chia seeds"),
                qty,
                tags,
            )
            for mt, food, qty, tags in meals
        ]

    if any(kw in combined for kw in ("hypertension", "high blood pressure")):
        cautions.append("Low-sodium preparation")

    if any(kw in combined for kw in ("kidney", "renal")):
        protein_factor = min(protein_factor, 1.0)
        cautions.append("Moderated protein for renal safety")

    if any(kw in combined for kw in ("cholesterol", "lipid", "triglyceride")):
        cautions.append("Heart-healthy soluble fiber & low saturated fat")

    if any(kw in combined for kw in ("thyroid", "hypothyroid", "levothyroxine")):
        cautions.append("Consistent timing around thyroid medication")

    if any(kw in combined for kw in ("warfarin", "anticoagulant", "blood thinner")):
        cautions.append("Consistent leafy-green Vitamin K intake")

    summary = ""
    if raw["medical_conditions"] or raw["medications"] or raw["injuries"]:
        summary = " Health cues: " + (", ".join(cautions) if cautions else "screening noted.")
    return max(1200, min(5000, calories)), protein_factor, meals, summary
