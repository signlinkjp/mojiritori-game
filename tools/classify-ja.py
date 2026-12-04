#!/usr/bin/env python3
"""Assigns a ぶんるい (category) to every Japanese word and every sense.

Reads   src/senses-ja.txt      reading|kanji|english|pos|count|index
        data.js                the word list and the curated primary gloss
Writes  src/categories-ja.txt  reading|index|category   (one line per sense)

The classifier combines, in this order of confidence:
  1. a manual table for words whose everyday meaning the other signals miss
  2. the kanji, by suffix / prefix (東部 → place, 頭部 → body, 技能 → skill)
  3. the English gloss, through a phrase table and WordNet's noun classes
  4. the part of speech (verbs → action, adjectives → feeling)

It needs Python 3 and NLTK's WordNet:
    pip install nltk
    python3 -c "import nltk; nltk.download('wordnet'); nltk.download('omw-1.4')"
The generated categories-ja.txt is committed, so the data build itself does not
need Python.
"""
import json
import re
import sys

try:
    import nltk
    from nltk.corpus import wordnet as wn
except ImportError:  # pragma: no cover
    sys.exit('This tool needs nltk + wordnet: pip install nltk && python3 -m nltk.downloader wordnet')

ROOT = __file__.rsplit('/tools/', 1)[0]
CATS = ['animal', 'food', 'plant', 'nature', 'person', 'action', 'feeling',
        'place', 'thing', 'body', 'time', 'skill', 'other']

# ---------------------------------------------------------------- manual words
# reading → category for the first sense. A word that needs a different
# category for its second sense ("reading:index") wins over this.
WORD = {
    'とうぶ': 'place', 'きかい': 'thing', 'ぎのう': 'skill', 'あたま': 'body',
    'かぜ': 'nature', 'はし': 'thing', 'かみ': 'thing', 'はな': 'plant',
    'つき': 'nature', 'ほし': 'nature', 'ひ': 'nature', 'みず': 'nature',
    'き': 'plant', 'こ': 'thing', 'とり': 'animal', 'かに': 'animal',
    'えび': 'animal', 'いか': 'animal', 'たこ': 'animal', 'すし': 'food',
    'ごはん': 'food', 'おかね': 'thing', 'じかん': 'time', 'きもち': 'feeling',
    'ゆめ': 'feeling', 'こども': 'person', 'こころ': 'feeling', 'いのち': 'other',
    'ちから': 'other', 'でんき': 'thing', 'かみなり': 'nature', 'くも': 'nature',
    'あめ': 'nature', 'ゆき': 'nature', 'そら': 'nature', 'うみ': 'nature',
    'やま': 'nature', 'かわ': 'nature', 'もり': 'nature', 'はやし': 'nature',
    'いえ': 'place', 'へや': 'place', 'まち': 'place', 'むら': 'place',
    'みち': 'place', 'えき': 'place', 'がっこう': 'place', 'びょういん': 'place',
    'ぎんこう': 'place', 'こうえん': 'place', 'としょかん': 'place',
    'くうこう': 'place', 'みせ': 'place', 'たてもの': 'place', 'にわ': 'place',
    'すな': 'nature', 'いし': 'nature', 'つち': 'nature', 'こおり': 'nature',
    'ほのお': 'nature', 'けむり': 'nature', 'ほこり': 'nature', 'くうき': 'nature',
    'おと': 'nature', 'いろ': 'other', 'かたち': 'other', 'かず': 'other',
    'なまえ': 'skill', 'ことば': 'skill', 'もじ': 'skill', 'えいご': 'skill',
    'にほんご': 'skill', 'すうがく': 'skill', 'おんがく': 'skill',
    'べんきょう': 'skill', 'しゅくだい': 'skill', 'じゅぎょう': 'skill',
    'れんしゅう': 'skill', 'しごと': 'action', 'かいぎ': 'action',
    'あそび': 'action', 'うごき': 'action', 'はなし': 'action',
    'たべもの': 'food', 'のみもの': 'food', 'くだもの': 'food', 'やさい': 'food',
    'さかな': 'animal', 'にく': 'food', 'たまご': 'food', 'こめ': 'food',
    'むぎ': 'plant', 'はなび': 'thing', 'おもちゃ': 'thing', 'ふく': 'thing',
    'くつ': 'thing', 'ぼうし': 'thing', 'めがね': 'thing', 'とけい': 'thing',
    'さいふ': 'thing', 'でんわ': 'thing', 'てれび': 'thing', 'らじお': 'thing',
    'ぱそこん': 'thing', 'すまほ': 'thing', 'かめら': 'thing', 'ほん': 'thing',
    'えんぴつ': 'thing', 'かばん': 'thing', 'つくえ': 'thing', 'いす': 'thing',
    'くるま': 'thing', 'でんしゃ': 'thing', 'じてんしゃ': 'thing', 'ふね': 'thing',
    'ひこうき': 'thing', 'ろけっと': 'thing', 'ばす': 'thing', 'たくしー': 'thing',
    'おちゃ': 'food', 'こーひー': 'food', 'みるく': 'food', 'ばたー': 'food',
    'ちーず': 'food', 'さとう': 'food', 'しお': 'food', 'あぶら': 'food',
    'ごま': 'food', 'まめ': 'food', 'いも': 'food', 'きのこ': 'plant',
    'わかめ': 'plant', 'のり': 'food', 'こんぶ': 'food', 'かまぼこ': 'food',
    'あさ': 'time', 'ひる': 'time', 'よる': 'time', 'ゆうがた': 'time',
    'よなか': 'time', 'あした': 'time', 'きのう': 'time', 'きょう': 'time',
    'ことし': 'time', 'きょねん': 'time', 'らいねん': 'time', 'まいにち': 'time',
    'しゅう': 'time', 'つき': 'nature', 'とし': 'time', 'とき': 'time',
    'こども': 'person', 'おとな': 'person', 'せんせい': 'person',
    'がくせい': 'person', 'ともだち': 'person', 'かぞく': 'person',
    'おとうさん': 'person', 'おかあさん': 'person', 'あかちゃん': 'person',
    'おとこ': 'person', 'おんな': 'person', 'ひと': 'person',
    'おうさま': 'person', 'おうじょ': 'person', 'ゆうしゃ': 'person',
    'おに': 'person', 'かみさま': 'person', 'てんし': 'person',
    'あくま': 'person', 'まほうつかい': 'person', 'とうぎゅう': 'action',
    'すもう': 'action', 'やきゅう': 'action', 'さっかー': 'action',
    'てにす': 'action', 'ぴんぽん': 'action', 'りょこう': 'action',
    'さんぽ': 'action', 'うんどう': 'action', 'りょうり': 'food',
    'おかし': 'food', 'おやつ': 'food', 'けーき': 'food', 'ちょこ': 'food',
    'あいす': 'food', 'ぷりん': 'food', 'じゅーす': 'food', 'らーめん': 'food',
    'うどん': 'food', 'ぱすた': 'food', 'さらだ': 'food', 'すーぷ': 'food',
    'すきやき': 'food', 'てんぷら': 'food', 'まきずし': 'food',
    'おにぎり': 'food', 'おべんとう': 'food', 'みそしる': 'food',
    'がっき': 'thing', 'ぴあの': 'thing', 'ぎたー': 'thing', 'たいこ': 'thing',
    'ふえ': 'thing', 'らっぱ': 'thing', 'ばいおりん': 'thing',
    'ぐんて': 'thing', 'ぼーる': 'thing', 'なわ': 'thing', 'ふうせん': 'thing',
    'はさみ': 'thing', 'のり': 'thing', 'ものさし': 'thing', 'こっぷ': 'thing',
    'さら': 'thing', 'おはし': 'thing', 'すぷーん': 'thing', 'ふぉーく': 'thing',
    'なべ': 'thing', 'かま': 'thing', 'れいぞうこ': 'thing',
    'せんたくき': 'thing', 'そうじき': 'thing', 'でんち': 'thing',
    'まど': 'place', 'どあ': 'place', 'かべ': 'place', 'ゆか': 'place',
    'てんじょう': 'place', 'かいだん': 'place', 'げんかん': 'place',
    'だいどころ': 'place', 'おふろ': 'place', 'おしいれ': 'place',
    'はしら': 'place', 'やね': 'place', 'ひさし': 'place',
    'かお': 'body', 'め': 'body', 'みみ': 'body', 'はな': 'body', 'くち': 'body',
    'て': 'body', 'あし': 'body', 'ゆび': 'body', 'ほね': 'body', 'かみのけ': 'body',
    'せなか': 'body', 'おなか': 'body', 'むね': 'body', 'くび': 'body',
    'かた': 'body', 'ひじ': 'body', 'ひざ': 'body', 'つめ': 'body',
    'まゆげ': 'body', 'ひとみ': 'body', 'なみだ': 'body', 'あせ': 'body',
    'しんぞう': 'body', 'はい': 'body', 'い': 'body', 'ち': 'body',
    'きんにく': 'body', 'のう': 'body', 'は': 'body', 'した': 'body',
    'おなか': 'body', 'へそ': 'body', 'こし': 'body', 'わき': 'body',
    'すね': 'body', 'かかと': 'body', 'てくび': 'body', 'あしくび': 'body',
    'うで': 'body', 'もも': 'body', 'つらら': 'nature',
    'いぬ': 'animal', 'ねこ': 'animal', 'うま': 'animal', 'うし': 'animal',
    'ぶた': 'animal', 'ひつじ': 'animal', 'やぎ': 'animal', 'にわとり': 'animal',
    'あひる': 'animal', 'がちょう': 'animal', 'はと': 'animal', 'からす': 'animal',
    'すずめ': 'animal', 'つばめ': 'animal', 'ふくろう': 'animal',
    'たか': 'animal', 'わし': 'animal', 'くじゃく': 'animal', 'きじ': 'animal',
    'らいおん': 'animal', 'とら': 'animal', 'ぞう': 'animal', 'きりん': 'animal',
    'しまうま': 'animal', 'かば': 'animal', 'さい': 'animal', 'らくだ': 'animal',
    'かんがるー': 'animal', 'こあら': 'animal', 'ぱんだ': 'animal',
    'さる': 'animal', 'くま': 'animal', 'おおかみ': 'animal', 'きつね': 'animal',
    'たぬき': 'animal', 'うさぎ': 'animal', 'ねずみ': 'animal', 'りす': 'animal',
    'しか': 'animal', 'いのしし': 'animal', 'こうもり': 'animal',
    'くじら': 'animal', 'いるか': 'animal', 'あざらし': 'animal',
    'かめ': 'animal', 'へび': 'animal', 'とかげ': 'animal', 'わに': 'animal',
    'かえる': 'animal', 'さかな': 'animal', 'たこ': 'animal', 'いか': 'animal',
    'えび': 'animal', 'かに': 'animal', 'くらげ': 'animal', 'ひとで': 'animal',
    'かい': 'animal', 'あさり': 'animal', 'しじみ': 'animal', 'たにし': 'animal',
    'ちょう': 'animal', 'とんぼ': 'animal', 'はち': 'animal', 'あり': 'animal',
    'くも': 'animal', 'かぶとむし': 'animal', 'くわがた': 'animal',
    'せみ': 'animal', 'ばった': 'animal', 'こおろぎ': 'animal', 'ほたる': 'animal',
    'かたつむり': 'animal', 'みみず': 'animal', 'あおむし': 'animal',
    'きょうりゅう': 'animal', 'まんもす': 'animal', 'ぺんぎん': 'animal',
}

# the curated everyday words: their first sense is fixed here
WORD.update({
    'ひょう': 'animal', 'おたまじゃくし': 'animal', 'いきもの': 'nature',
    'いんせき': 'nature', 'やまのぼり': 'action', 'きゅうこう': 'thing',
    'みかん': 'food', 'だいこん': 'food', 'ごぼう': 'food', 'れんこん': 'food',
    'うめぼし': 'food', 'のりまき': 'food', 'やきそば': 'food', 'たこやき': 'food',
    'おこのみやき': 'food', 'しちゅー': 'food', 'やきとり': 'food',
    'かきごおり': 'food', 'つけもの': 'food', 'あんまき': 'food', 'わたあめ': 'food',
    'あさがお': 'plant', 'くもり': 'nature', 'ゆうやけ': 'nature', 'ゆうひ': 'nature',
    'あさひ': 'nature', 'せいざ': 'nature', 'ぎんが': 'nature', 'しんりん': 'nature',
    'そらもよう': 'nature', 'ふもと': 'place', 'さんちょう': 'place',
    'ばしゃ': 'thing', 'しんかんせん': 'thing', 'とっきゅう': 'thing',
    'ざぶとん': 'thing', 'たんす': 'thing', 'しりょう': 'thing', 'てがみ': 'thing',
    'はがき': 'thing', 'えいが': 'thing', 'しんごう': 'thing', 'つりせん': 'thing',
    'せんえん': 'thing', 'こぜに': 'thing', 'こばん': 'thing',
    'しゃかい': 'other', 'よてい': 'other', 'ばんごう': 'other', 'こうつう': 'other',
    'ひみつ': 'other', 'ちかい': 'other', 'まわり': 'other', 'いそぎ': 'action',
    'よろこぶ': 'feeling', 'かなしむ': 'feeling', 'おもう': 'feeling',
    'かんがえる': 'skill', 'かんがえ': 'skill', 'しゅみ': 'action',
    'やくそく': 'action', 'こうえん': 'place', 'たいいく': 'skill',
    'こくご': 'skill', 'しゃかいか': 'skill', 'れきし': 'skill',
    'えほん': 'thing', 'ずかん': 'thing', 'しゃしん': 'thing', 'こよみ': 'thing',
    'きって': 'thing', 'ふうとう': 'thing', 'しんぶん': 'thing', 'ざっし': 'thing',
    'じてん': 'thing', 'でんわ': 'thing', 'すまほ': 'thing', 'ぱそこん': 'thing',
    'おかね': 'thing', 'たからもの': 'thing', 'ほうせき': 'thing',
    'きんか': 'thing', 'ぎんか': 'thing', 'こころ': 'feeling', 'なみだ': 'body',
    'えがお': 'body', 'いのち': 'other', 'ちから': 'other', 'げんき': 'feeling',
    'ゆうき': 'feeling', 'ほんき': 'feeling', 'ねがい': 'feeling',
    'きぼう': 'feeling', 'ちから': 'other',
})

# a second (or later) sense whose category the automatic rules get wrong
SENSE = {
    'とうぶ:1': 'body', 'じてん:0': 'thing', 'じてん:1': 'time', 'じてん:2': 'skill', 'きかい:1': 'other', 'きかい:2': 'feeling', 'かがく:1': 'skill',
    'きかん:1': 'thing', 'きかん:2': 'body', 'かいとう:1': 'skill',
    'けいこく:1': 'nature', 'じだい:1': 'time', 'じだい:2': 'thing',
    'そうぎょう:1': 'action', 'いもうと:1': 'person', 'つうかん:1': 'feeling',
    'しゅうねん:1': 'time', 'しょうがく:0': 'place', 'しょうがく:1': 'skill',
    'しょうがく:2': 'skill', 'かえす:0': 'action', 'かえす:1': 'action',
    'いたむ:0': 'feeling', 'いたむ:1': 'feeling', 'よろこぶ': 'feeling',
    'かなしむ': 'feeling', 'おもう': 'feeling', 'かんがえる': 'action',
    'しんぱい': 'feeling', 'あんしん': 'feeling', 'きんちょう': 'feeling',
}

# ---------------------------------------------------------------- English phrases
# whole-phrase overrides (checked before WordNet)
PHRASE = {
    'eastern part': 'place', 'western part': 'place', 'southern part': 'place',
    'northern part': 'place', 'central part': 'place', 'upper part': 'other',
    'lower part': 'other', 'head of a ward': 'person', 'head of': 'person',
    'rice ball': 'food', 'cooked rice': 'food', 'ice cream': 'food',
    'soy sauce': 'food', 'polar bear': 'animal', 'fruit bat': 'animal',
    'horned owl': 'animal', 'traffic light': 'thing', 'washing machine': 'thing',
    'vacuum cleaner': 'thing', 'stuffed animal': 'thing', 'wind chime': 'thing',
    'gold coin': 'thing', 'silver coin': 'thing', 'land rent': 'other',
    'one lump': 'other', 'whole year': 'time', 'next era': 'time',
    'main section': 'other', 'main object': 'other', 'one end': 'other',
    'putting in force': 'action', 'going and worshipping': 'action',
    'court dance': 'action', 'bamboo sword': None, 'industrial waste': None,
    'bloodstain': None, 'serum': None,
    'younger sister': 'person', 'older sister': 'person', 'older brother': 'person',
    'younger brother': 'person', 'sister-in-law': 'person',
    'society president': 'person', 'base on balls': 'action',
    'school': 'place', 'elementary school': 'place', 'high school': 'place',
    'junior high school': 'place', 'university': 'place', 'hospital': 'place',
    'police station': 'place', 'fire station': 'place', 'post office': 'place',
    'train station': 'place', 'bus stop': 'place', 'shopping mall': 'place',
    'department store': 'place', 'convenience store': 'place',
    'living room': 'place', 'dining room': 'place', 'bathroom': 'place',
    'kitchen': 'place', 'bedroom': 'place', 'classroom': 'place',
    'meeting room': 'place', 'entrance': 'place', 'staircase': 'place',
    'ceiling': 'place', 'floor': 'place', 'roof': 'place', 'wall': 'place',
    'window': 'place', 'door': 'place', 'gate': 'place', 'fence': 'thing',
    'public prosecutor': 'person', 'prime minister': 'person',
    'president': 'person', 'minister': 'person', 'teacher': 'person',
    'police officer': 'person', 'firefighter': 'person', 'salesperson': 'person',
    'office worker': 'person', 'company employee': 'person', 'civil servant': 'person',
    'doctors': 'person',
}

# word → category for the head noun of the gloss
EN = {
    'animal': """animal bird dog cat puppy kitten horse cow cattle pig sheep goat rabbit hare
        mouse mice rat squirrel fox wolf bear tiger lion elephant monkey ape gorilla
        panda koala kangaroo deer giraffe zebra hippo hippopotamus rhinoceros camel
        whale dolphin shark turtle tortoise frog snake lizard crocodile alligator
        dragon dinosaur penguin owl crow sparrow swan duck goose chicken hen rooster
        eagle hawk falcon butterfly bee ant spider crab shrimp prawn lobster octopus
        squid starfish jellyfish snail worm beetle dragonfly cricket grasshopper
        mosquito fly moth ladybug firefly cicada goldfish salmon tuna mackerel carp
        sardine seal otter beaver hedgehog bat beast insect bug fish creature
        livestock poultry mammoth tadpole polar_bear fruit_bat horned_owl sea_lion
        puppy kitten piglet fawn calf chick cub leopard tadpole gorilla""",
    'food': """food meal dish cuisine cooking rice bread meat beef pork ham bacon sausage
        vegetable fruit apple orange banana strawberry grape watermelon melon lemon
        peach pear cherry pineapple pumpkin carrot onion radish cucumber tomato
        cabbage potato corn mushroom tofu sugar oil noodle noodles ramen curry soup
        salad tempura sushi cake chocolate pudding yogurt juice coffee tea milk
        cheese butter egg eggs sandwich pizza pasta hamburger snack candy sweets
        cookie biscuit jam honey salt pepper sake beer wine water drink beverage
        breakfast lunch dinner bento lunchbox dessert miso seasoning spice sauce
        ketchup mayonnaise vinegar flour doughnut donut pancake waffle cereal
        porridge omelette rice_ball cooked_rice ice_cream soy_sauce mandarin radish
        burdock lotus_root pickled_plum sushi_roll fried_noodles takoyaki
        okonomiyaki stew yakitori shaved_ice pickles sweet_bean_paste cinnamon
        seaweed walnut chestnut peanut almond cashew coconut olive avocado
        blueberry raspberry peach apricot plum pear fig kiwi mango papaya
        grapefruit lime tangerine persimmon chestnut bean_jam""",
    'plant': """plant flower tree grass leaf leaves root roots seed seeds rose tulip lily
        violet sunflower daisy orchid carnation cherry_blossom pine bamboo cedar oak
        maple willow moss fern cactus herb shrub bush weed vine bud petal stem
        branch trunk forest woods jungle garden apple_tree cherry_tree mushroom
        seedling morning_glory fern moss palm lotus""",
    'nature': """nature weather rain snow wind cloud clouds sky star stars sun moon sunshine
        sunlight rainbow thunder lightning storm typhoon hurricane tornado earthquake
        tsunami volcano wave tide fog mist steam air oxygen water fire flame shadow
        dirt soil sand stone rock mineral universe galaxy planet comet meteor space
        earth globe season seasons ice glacier river lake sea ocean beach coast shore
        valley hill mountain cave desert field meadow grassland forest woods island
        peninsula cape bay gulf spring waterfall pond swamp marsh reef light
        darkness heat cold warmth moisture temperature climate phenomenon riverbed
        seabed underground north_wind south_wind tailwind tsunami constellation
        galaxy nebula aurora cloudy overcast sunset sunrise weather meteorite""",
    'person': """person people man woman boy girl child children baby infant adult father
        mother parent parents brother sister son daughter grandfather grandmother
        family friend teacher student pupil doctor nurse dentist lawyer police
        firefighter chef cook singer actor actress writer author artist musician
        scientist engineer farmer fisherman driver pilot king queen prince princess
        emperor empress president minister member employee worker customer guest
        neighbor colleague boss manager leader chief captain hero heroine god
        goddess angel devil pirate ninja samurai athlete player coach audience crowd
        ancestor ancestors descendant descendants relative relatives husband wife
        bride groom boyfriend girlfriend teenager youth elderly gentleman lady
        master servant priest monk nun soldier sailor astronaut magician clown
        dancer painter poet philosopher scholar professor principal mayor governor
        judge prosecutor witness suspect criminal thief burglar detective spy warrior
        knight twin twins cousin nephew niece uncle aunt grandchild grandson
        granddaughter baby_child toddler kid folks mankind human humanity""",
    'place': """place area region district city town village island country state province
        prefecture capital station airport port harbor harbour park school hospital
        bank library museum hall room shop store market street road avenue bridge
        temple shrine castle building floor farm garden space world heaven hell
        north south east west northeast northwest southeast southwest direction
        office headquarters factory warehouse restaurant cafe hotel inn theater
        theatre cinema stadium gymnasium pool zoo aquarium classroom kitchen
        bathroom bedroom hallway corridor entrance exit gate yard playground
        campsite parking garage stop crossroads intersection intersection coast
        suburb neighborhood countryside hometown municipality ward county territory
        kingdom republic nation address location site spot venue facility
        institution academy college preschool kindergarten nursery salon clinic
        pharmacy bakery bookstore supermarket mall arcade quay pier dock lighthouse
        observatory tower monument ruins cathedral church mosque palace mansion
        apartment condominium dormitory cabin hut cottage farmhouse ranch orchard
        plantation rice_field plantation tea_plantation schoolhouse""",
    'body': """head face eye eyes ear ears nose mouth tooth teeth tongue lip lips neck throat
        shoulder shoulders arm arms hand hands finger fingers leg legs foot feet knee
        knees back belly stomach chest breast heart lung lungs liver kidney kidneys
        bone bones skin hair nail nails pupil eyebrow eyebrows eyelash eyelashes
        forehead cheek cheeks chin waist hip hips wrist ankle elbow palm fist blood
        muscle nerve brain spine skull jaw thumb toe toes organ intestine intestines
        vein artery rib ribs joint heel thigh calf navel bellybutton""",
    'time': """time hour minute second day week month year century decade era period moment
        while morning afternoon evening night noon midnight dawn sunrise sunset today
        yesterday tomorrow now past present future birthday anniversary holiday
        vacation schedule date calendar age daytime nighttime weekday weekend spring
        summer autumn winter january february march april may june july august
        september october november december monday tuesday wednesday thursday friday
        saturday sunday""",
    'skill': """skill technique ability capacity talent art science study learning education
        language word words letter letters character characters sentence grammar
        vocabulary mathematics math arithmetic calculation music melody literature
        history geography philosophy law medicine engineering technology information
        knowledge memory idea ideas opinion thought question answer reason meaning
        name number news message story tale legend myth novel poem poetry drama
        speech talk conversation discussion greeting ceremony lesson class course
        subject research experiment examination test quiz homework assignment
        practice training exercise game play sport sports rule rules strategy
        tactics method way style manner custom culture tradition religion belief
        magic spell song lyrics report document record data communication
        announcement statement declaration explanation description translation
        interpretation pronunciation accent writing reading listening speaking
        examination""",
    'feeling': """feeling feelings emotion emotions love affection hope dream courage fear
        anxiety worry anger sadness sorrow joy happiness pleasure pain surprise
        regret loneliness kindness gentleness patience spirit mind mood temper
        character personality attitude health illness sickness energy power strength
        weakness beauty truth lie secret doubt trust respect honor pride shame
        jealousy envy desire wish prayer thanks gratitude apology sympathy compassion
        curiosity interest boredom excitement nervousness stress confidence
        satisfaction disappointment relief calm peace safety danger longing nostalgia
        absurd""",
    'action': """action act behavior behaviour movement motion operation execution construction
        cleaning shopping celebration wedding funeral festival accident incident
        fight quarrel battle game match race competition contest performance
        concert party picnic trip travel journey tour walk jump throw catch kick hit
        strike push pull lift carry transport transportation delivery shipment
        arrival departure return visit entry start beginning end finish stop change
        increase decrease growth reduction rise fall opening closing creation
        production manufacture sale purchase payment exchange transfer trade
        business labor task duty service help support rescue escape chase attack
        defense protection guard search investigation inspection trial
        debate argument contact connection relationship marriage divorce birth life
        repair destruction damage loss recovery success failure victory defeat win
        lose draw tie running shopping""",
    'thing': """thing object item tool instrument device machine appliance furniture vehicle
        car automobile train railway bicycle bike motorcycle motorbike plane airplane
        aircraft ship boat vessel rocket elevator lift escalator submarine yacht canoe
        raft helicopter carriage wagon cart truck bus taxi van balloon kite desk
        table chair stool pencil pen eraser notebook note bag backpack sock socks
        shirt hat cap glasses spectacles watch clock wallet purse telephone phone
        television radio computer laptop smartphone mobile camera scissors cup glass
        bottle refrigerator fridge pillow futon bed bath closet cupboard cabinet ring
        mirror toothbrush towel soap shampoo vase cushion signboard sign toy doll ball
        rope bucket brush comb candle lantern bell flag map ticket money coin bill
        treasure jewel gem diamond pearl crown necklace bracelet earring button
        zipper umbrella key lock box basket bin string thread needle cloth fabric
        silk cotton wool leather paper cardboard card envelope stamp newspaper
        magazine book dictionary picture photograph photo painting drawing poster
        calendar diary journal textbook workbook blackboard chalk whiteboard ruler
        calculator battery bulb lamp switch outlet plug wire cable pipe hose ladder
        hammer screwdriver nail screw saw fork spoon chopsticks plate bowl pot pan
        kettle stove oven microwave toaster blender fan heater air_conditioner stereo
        speaker headphone microphone drum guitar piano violin flute trumpet horn
        whistle costume mask wig helmet armor shield bubble
        machine tool cushion chest_of_drawers carriage shinkansen
        limited_express movie signal postcard letter envelope""",
}

# multi-word British / variant spellings that appear in the glosses
EXTRA_PHRASE = {
    'polar bear': 'animal', 'fruit bat': 'animal', 'horned owl': 'animal',
    'sea lion': 'animal', 'traffic light': 'thing', 'washing machine': 'thing',
    'vacuum cleaner': 'thing', 'stuffed animal': 'thing', 'wind chime': 'thing',
    'gold coin': 'thing', 'silver coin': 'thing', 'rice ball': 'food',
    'cooked rice': 'food', 'ice cream': 'food', 'soy sauce': 'food',
    'apple tree': 'plant', 'cherry tree': 'plant', 'cherry blossom': 'plant',
    'rice field': 'place', 'tea plantation': 'place', 'air conditioner': 'thing',
}

# POS
VERB = re.compile(r'^(v|vs)')
ADJ = re.compile(r'^adj')

LEX = {
    'noun.animal': 'animal', 'noun.food': 'food', 'noun.plant': 'plant',
    'noun.body': 'body', 'noun.person': 'person', 'noun.location': 'place',
    'noun.time': 'time', 'noun.act': 'action', 'noun.feeling': 'feeling',
    'noun.state': 'feeling', 'noun.attribute': 'feeling', 'noun.artifact': 'thing',
    'noun.object': 'thing', 'noun.substance': 'nature', 'noun.phenomenon': 'nature',
    'noun.communication': 'skill', 'noun.cognition': 'skill',
    'noun.quantity': 'other', 'noun.number': 'other', 'noun.group': 'person',
    'noun.event': 'other', 'noun.possession': 'thing', 'noun.shape': 'other',
    'noun.relation': 'other', 'noun.Tops': 'other', 'noun.motive': 'feeling',
    'noun.process': 'action', 'noun.other': 'other',
}

# kanji suffix → category (the last kanji decides a compound's head)
SUFFIX = [
    ('部', 'place'), ('房', 'place'), ('江', 'place'), ('堀', 'place'), ('県', 'place'), ('市', 'place'), ('町', 'place'), ('村', 'place'),
    ('区', 'place'), ('州', 'place'), ('国', 'place'), ('島', 'place'), ('港', 'place'),
    ('駅', 'place'), ('園', 'place'), ('校', 'place'), ('院', 'place'), ('館', 'place'),
    ('店', 'place'), ('場', 'place'), ('所', 'place'), ('室', 'place'), ('庁', 'place'),
    ('署', 'place'), ('城', 'place'), ('寺', 'place'), ('宮', 'place'), ('社', 'place'),
    ('地', 'place'), ('域', 'place'), ('道', 'place'), ('線', 'place'), ('街', 'place'),
    ('府', 'place'), ('都', 'place'), ('側', 'place'), ('岸', 'place'), ('浜', 'place'),
    ('岬', 'place'), ('湾', 'place'), ('岳', 'place'), ('台', 'place'), ('荘', 'place'),
    ('者', 'person'), ('士', 'person'), ('師', 'person'), ('員', 'person'),
    ('長', 'person'), ('官', 'person'), ('王', 'person'), ('后', 'person'),
    ('妃', 'person'), ('嬢', 'person'), ('僧', 'person'), ('婦', 'person'),
    ('親', 'person'), ('族', 'person'), ('友', 'person'), ('客', 'person'),
    ('民', 'person'), ('人', 'person'), ('男', 'person'), ('女', 'person'),
    ('子', 'person'), ('児', 'person'), ('徒', 'person'), ('弟', 'person'),
    ('妹', 'person'), ('兄', 'person'), ('姉', 'person'), ('父', 'person'),
    ('母', 'person'), ('祖', 'person'), ('医', 'person'), ('聖', 'person'),
    ('語', 'skill'), ('術', 'skill'), ('技', 'skill'), ('能', 'skill'), ('学', 'skill'),
    ('科', 'skill'), ('算', 'skill'), ('式', 'skill'), ('法', 'skill'), ('則', 'skill'),
    ('計', 'skill'), ('図', 'skill'), ('題', 'skill'), ('問', 'skill'), ('答', 'skill'),
    ('論', 'skill'), ('説', 'skill'), ('記', 'skill'), ('書', 'skill'), ('文', 'skill'),
    ('句', 'skill'), ('詩', 'skill'), ('歌', 'skill'), ('曲', 'skill'), ('画', 'skill'),
    ('史', 'skill'), ('教', 'skill'), ('育', 'skill'), ('議', 'skill'), ('案件', 'skill'),
    ('時', 'time'), ('秒', 'time'), ('日', 'time'), ('週', 'time'),
    ('月', 'time'), ('年', 'time'), ('期', 'time'), ('代', 'time'), ('暦', 'time'),
    ('朝', 'time'), ('昼', 'time'), ('夜', 'time'), ('晩', 'time'), ('夕', 'time'),
    ('花', 'plant'), ('草', 'plant'), ('木', 'plant'), ('葉', 'plant'),
    ('種', 'plant'), ('林', 'nature'), ('森', 'nature'), ('山', 'nature'),
    ('川', 'nature'), ('湖', 'nature'), ('海', 'nature'), ('空', 'nature'), ('雲', 'nature'),
    ('雨', 'nature'), ('雪', 'nature'), ('風', 'nature'), ('星', 'nature'), ('石', 'nature'),
    ('岩', 'nature'), ('砂', 'nature'), ('土', 'nature'), ('池', 'nature'), ('沼', 'nature'),
    ('滝', 'nature'), ('谷', 'nature'), ('丘', 'nature'), ('原', 'nature'), ('泉', 'nature'),
    ('虫', 'animal'), ('魚', 'animal'), ('鳥', 'animal'), ('獣', 'animal'), ('犬', 'animal'),
    ('猫', 'animal'), ('馬', 'animal'), ('牛', 'animal'), ('豚', 'animal'), ('羊', 'animal'),
    ('鶏', 'animal'), ('猿', 'animal'), ('熊', 'animal'), ('虎', 'animal'), ('鹿', 'animal'),
    ('象', 'animal'), ('鯨', 'animal'), ('貝', 'animal'), ('蝶', 'animal'), ('蜂', 'animal'),
    ('食', 'food'), ('飯', 'food'), ('米', 'food'), ('肉', 'food'), ('酒', 'food'),
    ('茶', 'food'), ('菓', 'food'), ('汁', 'food'), ('麺', 'food'), ('酪', 'food'),
    ('乳', 'food'), ('糖', 'food'), ('塩', 'food'), ('油', 'food'), ('味', 'food'),
    ('車', 'thing'), ('机', 'thing'), ('器', 'thing'), ('具', 'thing'), ('品', 'thing'),
    ('物', 'thing'), ('服', 'thing'), ('靴', 'thing'), ('帽', 'thing'), ('傘', 'thing'),
    ('鍵', 'thing'), ('箱', 'thing'), ('袋', 'thing'), ('紙', 'thing'), ('本', 'thing'),
    ('銭', 'thing'), ('金', 'thing'), ('糸', 'thing'), ('布', 'thing'), ('革', 'thing'),
    ('薬', 'thing'), ('毒', 'thing'), ('鏡', 'thing'), ('鐘', 'thing'), ('笛', 'thing'),
    ('電', 'thing'), ('機', 'thing'), ('炉', 'thing'), ('釜', 'thing'), ('皿', 'thing'),
    ('道', 'place'), ('橋', 'place'), ('門', 'place'), ('壁', 'place'), ('屋', 'place'),
]
SUFFIX = [(k, v) for k, v in SUFFIX if '?' not in k]

# kanji with an unambiguous meaning on their own
SINGLE = {
    '頭': 'body', '顔': 'body', '目': 'body', '耳': 'body', '鼻': 'body', '口': 'body',
    '歯': 'body', '舌': 'body', '首': 'body', '肩': 'body', '腕': 'body', '手': 'body',
    '足': 'body', '指': 'body', '脚': 'body', '膝': 'body', '背': 'body', '腹': 'body',
    '胸': 'body', '心': 'feeling', '胃': 'body', '腸': 'body', '骨': 'body', '皮': 'body',
    '肌': 'body', '髪': 'body', '爪': 'body', '瞳': 'body', '涙': 'body', '汗': 'body',
    '声': 'body', '息': 'body', '脳': 'body', '肺': 'body', '肝': 'body', '腎': 'body',
    '血': 'body', '脈': 'body', '筋': 'body',
    '山': 'nature', '川': 'nature', '海': 'nature', '空': 'nature', '雲': 'nature',
    '雨': 'nature', '雪': 'nature', '風': 'nature', '星': 'nature', '空': 'nature',
    '石': 'nature', '岩': 'nature', '砂': 'nature', '土': 'nature', '池': 'nature',
    '沼': 'nature', '滝': 'nature', '谷': 'nature', '丘': 'nature', '泉': 'nature',
    '花': 'plant', '草': 'plant', '木': 'plant', '葉': 'plant', '根': 'plant',
    '種': 'plant', '実': 'plant', '森': 'nature', '林': 'nature',
    '犬': 'animal', '猫': 'animal', '馬': 'animal', '牛': 'animal', '豚': 'animal',
    '羊': 'animal', '鶏': 'animal', '猿': 'animal', '熊': 'animal', '虎': 'animal',
    '鹿': 'animal', '象': 'animal', '鯨': 'animal', '虫': 'animal', '魚': 'animal',
    '鳥': 'animal', '獣': 'animal', '貝': 'animal', '蝶': 'animal', '蜂': 'animal',
    '飯': 'food', '米': 'food', '肉': 'food', '酒': 'food', '茶': 'food',
    '菓': 'food', '汁': 'food', '麺': 'food', '乳': 'food', '糖': 'food',
    '塩': 'food', '油': 'food', '薬': 'thing', '毒': 'thing',
    '日': 'time', '月': 'time', '年': 'time', '時': 'time', '分': 'time',
    '秒': 'time', '週': 'time', '期': 'time', '代': 'time', '朝': 'time',
    '昼': 'time', '夜': 'time', '晩': 'time', '夕': 'time',
    '学校': 'place', '部屋': 'place', '家': 'place', '店': 'place', '駅': 'place',
    '池': 'nature',
}

# a few kanji that must not be read as their usual category inside a compound
BLOCK = {
    '手紙': 'thing', '手続': 'action', '手当': 'thing', '手軽': 'feeling',
    '目上': 'person', '目下': 'person', '目安': 'other', '目的': 'other',
    '目録': 'thing', '目印': 'thing', '目立': 'action', '目標': 'other',
    '心配': 'feeling', '安心': 'feeling', '心中': 'other', '心当': 'other',
    '心掛': 'action', '心得': 'skill', '心臓': 'body',
    '人形': 'thing', '人参': 'food', '人気': 'feeling', '人種': 'person',
    '人間': 'person', '人口': 'other', '人材': 'person',
    '日本': 'place', '日記': 'thing', '日時': 'time', '日常': 'time',
    '月見': 'action', '月給': 'thing', '月末': 'time', '月曜': 'time',
    '見本': 'thing', '見学': 'action', '見事': 'feeling', '見出': 'thing',
    '見方': 'skill', '見通': 'other', '見舞': 'action',
    '水着': 'thing', '水泳': 'action', '水道': 'place', '水筒': 'thing',
    '火事': 'other', '火山': 'nature', '火曜': 'time', '火星': 'nature',
    '金魚': 'animal', '金曜': 'time', '金属': 'thing', '金庫': 'thing',
    '空手': 'action', '空港': 'place', '空気': 'nature', '空色': 'other',
    '大工': 'person', '大学': 'place', '大臣': 'person', '大統領': 'person',
    '小説': 'skill', '小学校': 'place', '中学': 'place', '中学校': 'place',
    '高校': 'place', '高等学校': 'place', '会社': 'place',
    '社長': 'person', '社会': 'other', '神社': 'place',
    '電気': 'thing', '電話': 'thing', '電車': 'thing', '電池': 'thing',
    '天気': 'nature', '天体': 'nature', '天使': 'person', '天皇': 'person',
    '花火': 'thing', '花見': 'action', '花嫁': 'person', '花瓶': 'thing',
    '草花': 'plant', '芝生': 'plant', '木材': 'thing',
    '貝殻': 'thing', '魚屋': 'place', '鳥屋': 'place',
    '石炭': 'nature', '石油': 'nature', '石鹸': 'thing',
    '医者': 'person', '学者': 'person', '記者': 'person', '作者': 'person',
    '読者': 'person', '選手': 'person', '運転手': 'person', '歌手': 'person',
    '歯医者': 'person', '子供': 'person', '子犬': 'animal', '子猫': 'animal',
}


EMOTION = re.compile(r'\b(like|love|hate|fear|envy|regret|rejoice|grieve|mourn|worry|surprise|delight|hurt|suffer|enjoy|dislike|prefer|hope|wish|pity)\b')


def emotion(pos, english):
    return bool(EMOTION.search(english))


# everyday compounds whose first kanji is a body part but whose meaning is not
BLOCK.update({
    '見せ場': 'other', '通学': 'action', '通勤': 'action', '通園': 'action',

    '事実': 'other', '現実': 'other', '実際': 'other', '実現': 'action',
    '実験': 'skill', '実行': 'action', '実力': 'skill', '実績': 'other',
    '効果': 'other', '影響': 'other', '結果': 'other', '原因': 'other',
    '内閣': 'other', '国会': 'other', '政府': 'other', '政治': 'other',
    '制度': 'other', '構造': 'other', '組織': 'other', '軍事': 'other',
    '予算': 'other', '理由': 'other', '基準': 'other', '基本': 'other',
    '普通': 'other', '一番': 'other', '株式': 'other', '資金': 'thing',
    '施設': 'place', '病室': 'place', '議長': 'person', '首脳': 'person',
    '日米': 'place', '家庭': 'person', '携帯': 'thing', '病気': 'body',
    '無茶': 'other', '無意味': 'other', '無理': 'other', '無駄': 'other',
    '無料': 'other', '無視': 'action', '無数': 'other', '無事': 'feeling',
    '無口': 'feeling', '無愛想': 'feeling', '無責任': 'feeling',
    '一部分': 'other', '大部分': 'other', '気分': 'feeling', '水分': 'nature',
    '身分': 'other', '分析': 'skill', '分類': 'skill', '分配': 'action',
    '分担': 'action', '分解': 'action', '分布': 'other', '分野': 'other',
    '病室': 'place', '工房': 'place', '工場': 'place', '事務所': 'place',
    '火力': 'nature', '水力': 'nature', '電力': 'thing', '体力': 'body',
    '脚力': 'body', '視力': 'body', '聴力': 'body', '能力': 'skill',
    '努力': 'action', '協力': 'action', '実力': 'skill', '全力': 'other',
    '魅力': 'feeling', '压力': 'other', '圧力': 'other', '引力': 'nature',

    '手遅れ': 'other', '手続き': 'action', '手続': 'action', '手当て': 'thing',
    '手当': 'thing', '手軽': 'feeling', '手頃': 'feeling', '手元': 'other',
    '手洗い': 'place', '手柄': 'other', '手抜き': 'action', '手触り': 'feeling',
    '手書き': 'action', '手本': 'skill', '手引': 'skill', '手前': 'other',
    '手順': 'skill', '手数': 'other', '手入れ': 'action', '手配': 'action',
    '手料理': 'food', '手作り': 'other', '手遅': 'other', '手段': 'skill',
    '手法': 'skill', '手芸': 'skill', '手品': 'skill', '手帳': 'thing',
    '手紙': 'thing', '手袋': 'thing', '手提げ': 'thing', '手桶': 'thing',
    '手斧': 'thing', '手錠': None, '手形': 'thing', '手話': 'skill',
    '目薬': 'thing', '目安': 'other', '目的': 'other', '目上': 'person',
    '目下': 'person', '目録': 'thing', '目印': 'thing', '目立つ': 'action',
    '目標': 'other', '目線': 'body', '目撃': 'action', '目次': 'skill',
    '目付': 'person', '目玉': 'body', '目鼻': 'body', '目分量': 'other',
    '口紅': 'thing', '口実': 'other', '口笛': 'thing', '口調': 'skill',
    '口座': 'thing', '口コミ': 'skill', '口径': 'other', '口火': 'other',
    '口元': 'body', '口癖': 'skill', '口答え': 'action', '口出し': 'action',
    '心配': 'feeling', '安心': 'feeling', '心当たり': 'skill', '心掛け': 'action',
    '心得': 'skill', '心臓': 'body', '心理': 'skill', '心底': 'feeling',
    '心身': 'body', '心意気': 'feeling', '心構え': 'feeling', '心残り': 'feeling',
    '足元': 'place', '足跡': 'thing', '足音': 'nature', '足並み': 'other',
    '足し算': 'skill', '足切り': 'action', '足踏み': 'action', '足首': 'body',
    '頭痛': 'body', '頭金': 'thing', '頭脳': 'body', '頭取': 'person',
    '頭数': 'other', '頭打ち': 'other', '頭文字': 'skill', '頭部': 'body',
    '背番号': 'other', '背中': 'body', '背景': 'other', '背面': 'place',
    '背広': 'thing', '背骨': 'body', '背丈': 'body',
    '耳元': 'body', '耳鳴り': 'body', '鼻先': 'body', '歯並び': 'body',
    '歯車': 'thing', '歯磨き': 'thing', '舌先': 'body', '首輪': 'thing',
    '首脳': 'person', '肩書き': 'other', '肩身': 'feeling', '腕前': 'skill',
    '腕時計': 'thing', '指輪': 'thing', '指先': 'body', '指図': 'action',
    '膝元': 'place', '胸元': 'body', '腹立ち': 'feeling', '骨組み': 'other',
    '肌着': 'thing', '毛糸': 'thing', '毛布': 'thing', '羽毛': 'body',
})


def clean(e):
    e = re.sub(r'\([^)]*\)', ' ', e)
    e = re.split(r'[;:/]', e)[0]
    e = re.split(r',', e)[0]
    return e.strip().lower()


STOP = set('''of in on at for with from between under by into to over after before during per
    as about against through up down out off around along across behind beyond within
    without toward towards upon and or'''.split())


def head_of(e):
    toks = [t for t in re.findall(r"[a-z][a-z'-]*", clean(e)) if t not in ('a', 'an', 'the')]
    out = []
    for t in toks:
        if t in STOP:
            break
        out.append(t)
    return out[-1] if out else (toks[-1] if toks else ''), ' '.join(out)


EN_MAP = {}
PHRASE_EN = dict(EXTRA_PHRASE)
for cat, text in EN.items():
    for token in text.replace('\n', ' ').split():
        token = token.strip()
        if not token:
            continue
        if '_' in token:
            PHRASE_EN.setdefault(token.replace('_', ' '), cat)
        else:
            EN_MAP.setdefault(token, cat)


CONCRETE = {
    'noun.animal': 'animal', 'noun.food': 'food', 'noun.plant': 'plant',
    'noun.body': 'body', 'noun.person': 'person', 'noun.location': 'place',
    'noun.time': 'time', 'noun.artifact': 'thing', 'noun.object': 'thing',
    'noun.substance': 'nature', 'noun.phenomenon': 'nature',
    'noun.communication': 'skill', 'noun.cognition': 'skill',
}


def wordnet_cat(phrase, head):
    for cand in ('_'.join(phrase.split()), head):
        if not cand:
            continue
        syns = wn.synsets(cand, pos=wn.NOUN)
        if syns:
            return CONCRETE.get(syns[0].lexname())
    return None


def real_verb(pos):
    return any(re.match(r'(v[0-9]|v[kgnztdhbmp]|vs-s)', t.strip()) for t in re.split(r'[,|]', pos))


def has_pos(pos, prefix):
    return any(t.strip().startswith(prefix) for t in re.split(r'[,|]', pos))


def proper_cat(english):
    """A gloss that starts with a capital letter and is one word is a name."""
    raw = re.sub(r'\([^)]*\)', ' ', english).strip()
    m = re.match(r'([A-Z][A-Za-z\'-]+)', raw)
    if not m:
        return None
    if len(raw.split()) > 3:
        return None
    syns = wn.synsets(m.group(1).lower(), pos=wn.NOUN)
    if syns and syns[0].lexname() == 'noun.person':
        return 'person'
    for syn in syns[:6]:
        if syn.lexname() == 'noun.location':
            return 'place'
    if syns and syns[0].lexname() in ('noun.object', 'noun.artifact', 'noun.group'):
        return 'place'
    if syns:
        return 'place'
    return None


def classify(word, kanji, english, pos, idx):
    key = '%s:%d' % (word, idx)
    if key in SENSE:
        return SENSE[key]
    if idx == 0 and word in WORD:
        return WORD[word]
    if kanji in BLOCK:
        return BLOCK[kanji] if BLOCK[kanji] in CATS else 'other'

    phrase = clean(english)
    if phrase in PHRASE:
        v = PHRASE[phrase]
        if v:
            return v
    if phrase in PHRASE_EN:
        return PHRASE_EN[phrase]

    # verbs and adjectives first: a kanji inside them must not decide
    if english.strip().lower().startswith('to ') or real_verb(pos):
        return 'feeling' if emotion(pos, english) else 'action'
    if has_pos(pos, 'adj'):
        return 'feeling'
    if has_pos(pos, 'adv'):
        return EN_MAP.get(head_of(english)[0], 'other')
    if has_pos(pos, 'num'):
        return 'other'

    if word in ('にんげん', 'ひとびと'):
        return 'person'
    if kanji in SINGLE:
        return SINGLE[kanji]

    head, phrase2 = head_of(english)
    cat = EN_MAP.get(head)
    if cat:
        return cat

    if english and english[0].isupper():
        cat = proper_cat(english)
        if cat:
            return cat

    # compound kanji: a body-part first kanji, then the usual suffix heads
    if len(kanji) >= 2 and kanji[0] in SINGLE and SINGLE[kanji[0]] == 'body':
        if not (kanji.endswith('者') or kanji.endswith('員')):
            return 'body'
    for suf, catt in SUFFIX:
        if kanji.endswith(suf):
            return catt

    cat = wordnet_cat(phrase2, head)
    if cat and cat != 'other':
        return cat

    if has_pos(pos, 'vs'):
        return 'action'
    return 'other'


def main():
    rows = []
    for line in open(ROOT + '/src/senses-ja.txt', encoding='utf-8'):
        line = line.strip()
        if not line or line.startswith('#'):
            continue
        p = line.split('|')
        word, kanji, english, pos = p[0], p[1], p[2], p[3]
        idx = int(p[-1])
        rows.append((word, idx, classify(word, kanji, english, pos, idx)))

    out = ROOT + '/src/categories-ja.txt'
    with open(out, 'w', encoding='utf-8') as f:
        f.write('# reading|sense|category — generated by tools/classify-ja.py\n')
        for w, i, c in rows:
            f.write('%s|%d|%s\n' % (w, i, c))
    from collections import Counter
    print(Counter(c for _, _, c in rows).most_common())
    print('wrote', out, len(rows), 'senses')


if __name__ == '__main__':
    main()
