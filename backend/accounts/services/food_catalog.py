"""Seed catalog of Kerala and pan-Indian foods with macros per serving."""

from decimal import Decimal

SEED_FOODS = [
    ("Puttu & Kadala Curry", "kerala", "1 cylindrical piece + 1 cup", 380, "13.0", "62.0", "8.5", True),
    ("Appam & Vegetable Stew", "kerala", "2 appams + 1 bowl", 310, "7.0", "52.0", "8.0", True),
    ("Appam & Egg Roast", "kerala", "2 appams + 1 egg", 365, "13.5", "46.0", "13.0", False),
    ("Idiyappam & Egg Curry", "kerala", "3 string hoppers + 1 bowl", 340, "12.0", "50.0", "10.0", False),
    ("Kerala Red Matta Rice & Fish Curry", "kerala", "1.5 cups rice + 1 piece fish", 450, "26.0", "64.0", "9.0", False),
    ("Kerala Red Matta Rice (Cooked)", "kerala", "1 cup (180g)", 215, "4.5", "45.0", "1.5", True),
    ("Avial (Mixed Veg Coconut Curry)", "kerala", "1 bowl (150g)", 165, "3.5", "16.0", "10.0", True),
    ("Cabbage Thoran", "kerala", "1 cup (120g)", 110, "2.8", "11.0", "6.2", True),
    ("Kerala Fish Fry (Ayila / Mackerel)", "kerala", "1 medium fish (120g)", 240, "23.0", "3.0", "15.0", False),
    ("Nadan Chicken Curry", "kerala", "1 bowl (180g)", 295, "27.0", "7.5", "17.0", False),
    ("Kerala Parotta & Chicken Curry", "kerala", "2 parottas + 1 bowl", 610, "28.0", "68.0", "24.0", False),
    ("Steamed Nendran Banana", "kerala", "1 medium banana (120g)", 145, "1.6", "36.0", "0.4", True),
    ("Sambharam (Spiced Buttermilk)", "kerala", "1 glass (250ml)", 48, "2.2", "4.5", "2.0", True),
    ("Idli & Sambar", "indian", "3 idlis + 1 bowl sambar", 270, "9.5", "51.0", "2.5", True),
    ("Plain Dosa & Sambar", "indian", "1 dosa + 1 bowl sambar", 260, "7.0", "44.0", "6.0", True),
    ("Masala Dosa & Chutney", "indian", "1 masala dosa + chutney", 385, "8.5", "56.0", "13.5", True),
    ("Wheat Chapati / Roti", "indian", "2 medium rotis", 210, "6.8", "40.0", "2.4", True),
    ("Dal Tadka (Cooked Lentils)", "indian", "1 bowl (180g)", 190, "10.5", "26.0", "4.5", True),
    ("Paneer Bhurji", "protein", "1 bowl (150g)", 285, "18.5", "6.0", "20.5", True),
    ("Grilled Chicken Breast", "protein", "150g portion", 245, "44.0", "0.0", "5.5", False),
    ("Boiled Eggs (Whole)", "protein", "2 large eggs", 155, "12.6", "1.1", "10.6", False),
    ("Egg White Omelette", "protein", "4 egg whites", 72, "14.5", "1.0", "0.5", False),
    ("Oats with Milk & Chia", "indian", "1 bowl (250ml milk + 40g oats)", 290, "12.0", "42.0", "8.0", True),
    ("Vegetable Poha", "indian", "1 plate (180g)", 250, "5.5", "45.0", "5.5", True),
    ("Sprouted Moong Salad", "snack", "1 cup (130g)", 135, "9.8", "22.0", "0.8", True),
    ("Roasted Chana / Peanuts", "snack", "35g handful", 155, "7.2", "13.0", "8.5", True),
    ("Whey Protein Shake (Water)", "protein", "1 scoop (30g)", 120, "24.0", "3.0", "1.5", True),
    ("Pazham Pori (Banana Fritter)", "kerala", "1 piece", 195, "2.0", "31.0", "7.0", True),
]


def seed_food_items(FoodItemModel=None):
    """Idempotently populate the Kerala & Indian nutrition catalog."""
    if FoodItemModel is None:
        from accounts.models import FoodItem as FoodItemModel
    created = 0
    for name, category, serving_desc, calories, protein, carbs, fats, is_veg in SEED_FOODS:
        _, was_created = FoodItemModel.objects.get_or_create(
            name=name,
            defaults={
                "category": category,
                "serving_description": serving_desc,
                "calories": calories,
                "protein_g": Decimal(protein),
                "carbs_g": Decimal(carbs),
                "fats_g": Decimal(fats),
                "is_vegetarian": is_veg,
                "is_custom": False,
            },
        )
        if was_created:
            created += 1
    return created
