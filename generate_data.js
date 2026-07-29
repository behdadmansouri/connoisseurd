const fs = require('fs');

const generateDistribution = (avg, total) => {
  const dist = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0, 10: 0 };
  let remaining = total;
  
  const mean = avg;
  const stdDev = 1.5;
  
  for (let i = 1; i <= 10; i++) {
    const prob = Math.exp(-Math.pow(i - mean, 2) / (2 * Math.pow(stdDev, 2)));
    dist[i] = prob;
  }
  
  const sumProb = Object.values(dist).reduce((a, b) => a + b, 0);
  for (let i = 1; i <= 10; i++) {
    dist[i] = Math.floor((dist[i] / sumProb) * total);
    remaining -= dist[i];
  }
  
  const closest = Math.round(avg);
  if (closest >= 1 && closest <= 10) {
    dist[closest] += remaining;
  } else {
    dist[10] += remaining;
  }
  
  return dist;
};

// Generate random average close to primary
const getAxisAvg = (primary) => {
  let val = primary + (Math.random() * 2 - 1);
  return Math.max(1, Math.min(10, val)).toFixed(1);
};

const paintings = [
  {
    id: "starry-night",
    image: "data/images/image_0.jpg",
    title: "The Starry Night",
    artist: "Vincent van Gogh",
    country: "Netherlands",
    year: "1889",
    movement: "Post-Impressionism",
    medium: "Oil on canvas",
    location: "Museum of Modern Art (MoMA)",
    rating: 9.4,
    totalRatings: 12450,
    story: {
      killer: "Van Gogh actually hated this painting - he thought it was a failure and told his brother Theo that other works from the asylum were way better.",
      axesText: {
        context: "Van Gogh voluntarily checked himself into the Saint-Paul-de-Mausole asylum in May 1889. He painted it from the view outside his east-facing bedroom window, but added the village from imagination since it wasn't actually visible.",
        craft: "Despite being a 'night scene,' he painted it during daytime sessions. Physicists later discovered the swirling patterns perfectly match the mathematical principles of turbulent flow in fluid dynamics.",
        emotion: "The large, flame-like cypress tree in the foreground was associated with mourning and cemeteries in Provencal culture, giving the painting an undercurrent of mortality beneath its vibrant, swirling beauty."
      }
    }
  },
  {
    id: "girl-with-pearl-earring",
    image: "data/images/image_1.jpg",
    title: "Girl with a Pearl Earring",
    artist: "Johannes Vermeer",
    country: "Netherlands",
    year: "c. 1665",
    movement: "Dutch Golden Age",
    medium: "Oil on canvas",
    location: "Mauritshuis",
    rating: 9.2,
    totalRatings: 8340,
    story: {
      killer: "That famous 'pearl' is almost certainly fake - scientific analysis in 2014 showed it's probably a polished glass or lacquered drop earring, not a real pearl at all.",
      axesText: {
        context: "The painting wasn't called 'Girl with a Pearl Earring' until 1995; before that it was 'Girl with a Turban.' It's not a portrait but a 'tronie' - a character study depicting an idealized figure rather than a real person.",
        craft: "Vermeer used natural ultramarine pigment derived from crushed lapis lazuli, imported all the way from Afghanistan, to achieve the turban's vivid blue. He kept using this ruinously expensive material even when he was broke.",
        emotion: "The figure's ambiguous expression and over-the-shoulder glance create an intimate, fleeting connection with the viewer, as if she has just been interrupted mid-sentence."
      }
    }
  },
  {
    id: "great-wave",
    image: "data/images/image_2.jpg",
    title: "The Great Wave off Kanagawa",
    artist: "Katsushika Hokusai",
    country: "Japan",
    year: "c. 1831",
    movement: "Ukiyo-e",
    medium: "Woodblock print",
    location: "Multiple",
    rating: 9.3,
    totalRatings: 15200,
    story: {
      killer: "Hokusai was about 70 years old when he made this, used over 30 different pen names in his career, and produced roughly 30,000 works before dying at 88.",
      axesText: {
        context: "The Great Wave is the first in Hokusai's series 'Thirty-six Views of Mount Fuji.' Despite the wave dominating the composition, Mount Fuji is the actual subject, visible as a tiny triangle in the background.",
        craft: "It's a mass-produced woodblock print. The striking blue comes from Prussian blue, a synthetic European pigment imported through Dutch traders, which the printers mixed with traditional Japanese indigo.",
        emotion: "The massive, claw-like wave threatens to crush the tiny, helpless fishermen below, beautifully capturing the terrifying, awe-inspiring power of nature over humanity."
      }
    }
  },
  {
    id: "nighthawks",
    image: "data/images/image_3.jpg",
    title: "Nighthawks",
    artist: "Edward Hopper",
    country: "USA",
    year: "1942",
    movement: "American Realism",
    medium: "Oil on canvas",
    location: "Art Institute of Chicago",
    rating: 9.1,
    totalRatings: 10400,
    story: {
      killer: "Hopper's wife Jo posed for the woman in the painting, and there's no door on the diner - look closely, there's literally no way in or out.",
      axesText: {
        context: "It was finished in January 1942, just weeks after Pearl Harbor. The title 'Nighthawks' probably comes from Jo Hopper's notes describing the man at the bar as having a nose like a 'night hawk's beak.'",
        craft: "The stark, unnatural fluorescent lighting (a new technology at the time) spilling out onto the dark, empty street creates intense dramatic contrast and isolates the figures in a cinematic, artificial glow.",
        emotion: "Hopper famously said, 'Unconsciously, probably, I was painting the loneliness of a large city.' The lack of a visible exit traps the figures in their silent, shared isolation."
      }
    }
  },
  {
    id: "the-kiss",
    image: "data/images/image_4.jpg",
    title: "The Kiss",
    artist: "Gustav Klimt",
    country: "Austria",
    year: "1907-1908",
    movement: "Art Nouveau",
    medium: "Oil and gold leaf on canvas",
    location: "Belvedere, Vienna",
    rating: 9.2,
    totalRatings: 11500,
    story: {
      killer: "The Belvedere Museum bought this painting before Klimt even finished it for 25,000 crowns - the previous record for a painting in Austria was just 500 crowns.",
      axesText: {
        context: "It was painted during Klimt's 'Golden Period' as a kind of creative redemption after his earlier university ceiling paintings were publicly condemned as pornographic by Viennese society.",
        craft: "Klimt's father and brother were gold engravers. Here, he used real gold leaf, silver, and platinum on a perfectly square canvas, blending classical oil painting with flat, Byzantine-inspired mosaics.",
        emotion: "While deeply romantic, there is a subtle tension: the woman's feet grip the edge of a precipice covered in flowers, suggesting that love is a blend of ecstasy and danger."
      }
    }
  },
  {
    id: "wanderer-above-sea-of-fog",
    image: "data/images/image_5.jpg",
    title: "Wanderer above the Sea of Fog",
    artist: "Caspar David Friedrich",
    country: "Germany",
    year: "c. 1818",
    movement: "Romanticism",
    medium: "Oil on canvas",
    location: "Hamburger Kunsthalle",
    rating: 8.6,
    totalRatings: 6700,
    story: {
      killer: "The landscape isn't a real place - Friedrich Frankensteined it together from sketches of completely different mountain locations across Germany and Switzerland.",
      axesText: {
        context: "The painting has become the defining image of Romanticism. Nobody knows for sure who the man is; theories range from Friedrich himself to a forestry official who died in the Napoleonic Wars.",
        craft: "Friedrich used his signature 'Rückenfigur' (back-figure) technique, painting the subject from behind. This forces the viewer to collapse the distance and experience the landscape through the subject's own eyes.",
        emotion: "The vast 'sea of fog' serves as a visual metaphor for the unknown, the uncertainty of the future, and the sublime boundary between the earthly and the spiritual."
      }
    }
  },
  {
    id: "sunday-afternoon-grande-jatte",
    image: "data/images/image_6.jpg",
    title: "A Sunday Afternoon on the Island of La Grande Jatte",
    artist: "Georges Seurat",
    country: "France",
    year: "1884-1886",
    movement: "Neo-Impressionism / Pointillism",
    medium: "Oil on canvas",
    location: "Art Institute of Chicago",
    rating: 8.5,
    totalRatings: 7200,
    story: {
      killer: "Seurat spent over two years making this painting entirely out of tiny dots, and made nearly 60 preparatory sketches before touching the final canvas.",
      axesText: {
        context: "The island of La Grande Jatte was a real spot on the Seine where Parisians of all social classes came to relax. The painting later inspired the famous musical 'Sunday in the Park with George.'",
        craft: "This monumental 7-by-10-foot canvas was the manifesto for Pointillism. Rather than mixing colors on a palette, Seurat applied millions of distinct dots of pure pigment, relying on the viewer's eye to optically blend them.",
        emotion: "Despite the sunny subject matter, the figures are strangely rigid, silent, and isolated from one another, giving the park scene an eerie, frozen-in-time quality."
      }
    }
  },
  {
    id: "ophelia",
    image: "data/images/image_7.jpg",
    title: "Ophelia",
    artist: "John Everett Millais",
    country: "UK",
    year: "1851-1852",
    movement: "Pre-Raphaelite Brotherhood",
    medium: "Oil on canvas",
    location: "Tate Britain, London",
    rating: 8.8,
    totalRatings: 4500,
    story: {
      killer: "The model, Elizabeth Siddal, lay in a bathtub of water for hours while Millais painted - the oil lamps heating it went out, she didn't complain, and she nearly died of pneumonia.",
      axesText: {
        context: "Depicting the tragic drowning of Ophelia from Shakespeare's Hamlet, Siddal's father was so furious over her near-death experience that he threatened to sue Millais for 50 pounds.",
        craft: "Millais was obsessed with botanical accuracy. He spent months painting the riverbank and flowers outdoors in Surrey before returning to his London studio to add the figure floating in a bathtub.",
        emotion: "Every flower carries symbolic weight from Shakespeare's text (poppies for death, violets for faithfulness). The contrast between the vibrant, lush nature and the pale, dying girl makes the tragedy profoundly haunting."
      }
    }
  },
  {
    id: "garden-of-earthly-delights",
    image: "data/images/image_8.jpg",
    title: "The Garden of Earthly Delights",
    artist: "Hieronymus Bosch",
    country: "Netherlands",
    year: "c. 1490-1510",
    movement: "Early Netherlandish",
    medium: "Oil on oak panels",
    location: "Museo del Prado",
    rating: 8.9,
    totalRatings: 9100,
    story: {
      killer: "In the Hell panel, there's a monster singing from musical notes written on someone's butt - researchers transcribed it into a playable 500-year-old song.",
      axesText: {
        context: "The massive triptych reads like a three-act play: Paradise, a garden of earthly pleasures, and Hell. Its explicitly carnal imagery suggests it was commissioned for a noble family's private viewing, not a church.",
        craft: "Bosch's surreal imagination pre-dates Salvador Dali by 400 years. The entire triptych is unified by a continuous, meticulously detailed horizon line that creates one seamless panoramic world.",
        emotion: "It is a dizzying, overwhelming masterclass in sensory overload. Despite 500 years of scholarship, viewers are still left oscillating between amusement at the bizarre creatures and existential dread at the final panel."
      }
    }
  },
  {
    id: "saturn-devouring-his-son",
    image: "data/images/image_9.jpg",
    title: "Saturn Devouring His Son",
    artist: "Francisco Goya",
    country: "Spain",
    year: "c. 1820-1823",
    movement: "Romanticism",
    medium: "Oil mural transferred to canvas",
    location: "Museo del Prado",
    rating: 7.5,
    totalRatings: 5200,
    story: {
      killer: "Goya painted this directly on his dining room wall - it was never meant for anyone to see, and he never even gave it a title.",
      axesText: {
        context: "It's one of 14 'Black Paintings' Goya made on the walls of the 'Quinta del Sordo' (Villa of the Deaf Man). Decades after his death, someone literally hacked the paintings off the walls to transfer them to canvas.",
        craft: "Goya stripped the classical myth of all its dignity. The brushwork is violent, rapid, and thick, utilizing extreme contrast to plunge the background into pure, terrifying darkness.",
        emotion: "Painted when Goya was completely deaf, politically disillusioned, and mentally unwell, it radiates pure madness and despair. Saturn is a wild-eyed, frantic monster caught mid-act."
      }
    }
  },
  {
    id: "las-meninas",
    image: "data/images/image_10.jpg",
    title: "Las Meninas",
    artist: "Diego Velazquez",
    country: "Spain",
    year: "1656",
    movement: "Spanish Golden Age",
    medium: "Oil on canvas",
    location: "Museo del Prado",
    rating: 8.8,
    totalRatings: 6100,
    story: {
      killer: "There's a mirror in the back of the room reflecting the King and Queen of Spain - meaning you, the viewer, are standing exactly where the royals stood.",
      axesText: {
        context: "The scene shows the five-year-old Infanta Margaret Theresa and her entourage. Art historian Jonathan Brown coined 'Las Meninas Fatigue Syndrome' for the scholarly exhaustion caused by trying to decode its mysteries.",
        craft: "Velazquez's mastery of perspective and loose, almost impressionistic brushwork (when viewed up close) creates a startling 3D effect. He paints himself into the scene, working on a canvas we cannot see.",
        emotion: "It creates a dizzying psychological loop: are we looking at the painting, or is the painting looking at us? It invites the viewer into a highly intimate, frozen moment of royal life."
      }
    }
  },
  {
    id: "tower-of-babel",
    image: "data/images/image_11.jpg",
    title: "The Tower of Babel",
    artist: "Pieter Bruegel the Elder",
    country: "Netherlands",
    year: "1563",
    movement: "Northern Renaissance",
    medium: "Oil on oak wood panel",
    location: "Kunsthistorisches Museum",
    rating: 8.3,
    totalRatings: 4800,
    story: {
      killer: "Bruegel modeled the tower after the Roman Colosseum, which he'd visited in person, and if you look closely the whole thing is sinking into the ground on the left side.",
      axesText: {
        context: "King Nimrod inspects the work in the foreground. The painting is also read as commentary on 16th-century Antwerp, a booming, multicultural city where 'confusion of tongues' was a lived reality.",
        craft: "The microscopic level of detail is insane. It functions as an encyclopedia of 16th-century construction technology, depicting tread-wheel cranes, mortar mixers, and entire workers' homes built directly into the structure.",
        emotion: "The visible tilt of the sinking architecture serves as a quiet, inevitable visual metaphor for the hubris and doomed instability of humanity's grandest ambitions."
      }
    }
  },
  {
    id: "arnolfini-portrait",
    image: "data/images/image_12.jpg",
    title: "The Arnolfini Portrait",
    artist: "Jan van Eyck",
    country: "Netherlands",
    year: "1434",
    movement: "Early Netherlandish",
    medium: "Oil on oak panel",
    location: "National Gallery, London",
    rating: 8.4,
    totalRatings: 5600,
    story: {
      killer: "Van Eyck signed the painting not with 'painted by' but with 'Jan van Eyck was here, 1434' - written in elaborate script right above the mirror.",
      axesText: {
        context: "Believed to depict Italian merchant Giovanni di Nicolao Arnolfini and his wife, scholars debate whether it's a marriage portrait, a memorial for a deceased wife, or simply a domestic commission.",
        craft: "The tiny convex mirror on the back wall flawlessly reflects the entire room in reverse, including two people walking in. Around its frame are ten microscopic scenes from the Passion of Christ.",
        emotion: "Every object pulses with quiet symbolic weight, the single lit candle for God's eye, the dog for fidelity, giving the deeply still room an atmosphere of solemn, almost sacred significance."
      }
    }
  },
  {
    id: "judith-slaying-holofernes",
    image: "data/images/image_13.jpg",
    title: "Judith Slaying Holofernes",
    artist: "Artemisia Gentileschi",
    country: "Italy",
    year: "c. 1620",
    movement: "Baroque",
    medium: "Oil on canvas",
    location: "Uffizi Gallery",
    rating: 8.3,
    totalRatings: 3400,
    story: {
      killer: "Gentileschi painted this after being raped by her painting tutor at age 17, and surviving a trial where she was tortured to 'verify' her testimony - she gave Judith her own face.",
      axesText: {
        context: "While male painters like Caravaggio painted Judith looking squeamish and delicate, Gentileschi’s Judith is depicted as a determined, physically strong woman doing the brutal work of execution.",
        craft: "The dramatic use of chiaroscuro (extreme light and dark) owes a debt to Caravaggio, but the astonishingly realistic physics of the blood spurting across the white sheets is entirely her own.",
        emotion: "The painting radiates unfiltered, visceral power. The women don't flinch or look away; they press the sword through the neck with terrifying, unified physical determination."
      }
    }
  },
  {
    id: "rain-steam-speed",
    image: "data/images/image_14.jpg",
    title: "Rain, Steam and Speed",
    artist: "J.M.W. Turner",
    country: "UK",
    year: "1844",
    movement: "Romanticism",
    medium: "Oil on canvas",
    location: "National Gallery, London",
    rating: 8.0,
    totalRatings: 3100,
    story: {
      killer: "Legend says Turner stuck his head out of a train window in a rainstorm for several minutes just to experience the sensation of speed firsthand before painting this.",
      axesText: {
        context: "The painting captures a locomotive hurtling across Brunel's Maidenhead Railway Bridge. Critics at the time doubted the bridge's daringly flat arches would hold, but it still stands today.",
        craft: "Often cited as a bridge between Romanticism and Impressionism, Turner dissolved solid forms into atmospheric hazes of light and color decades before Monet popularized the technique.",
        emotion: "A tiny hare running along the tracks (now barely visible due to fading paint) represents the terrified speed of nature fleeing from the relentless, overwhelming force of the new industrial machine."
      }
    }
  },
  {
    id: "bar-at-folies-bergere",
    image: "data/images/image_15.jpg",
    title: "A Bar at the Folies-Bergère",
    artist: "Édouard Manet",
    country: "France",
    year: "1882",
    movement: "Impressionism",
    medium: "Oil on canvas",
    location: "The Courtauld Gallery",
    rating: 8.1,
    totalRatings: 4200,
    story: {
      killer: "Look at the mirror behind the barmaid - her reflection is shifted to the right and shows her talking to a man who isn't standing in front of her, defying basic physics.",
      axesText: {
        context: "This was Manet's last major painting before his death. The barmaid, Suzon, was a real employee at the famous Folies-Bergere music hall in Paris.",
        craft: "For decades, critics accused Manet of messing up the perspective. However, a 2000 analysis proved the geometry is actually perfectly plausible if the viewer is standing slightly to the right of center.",
        emotion: "Amid the dizzying, glittering spectacle of the Parisian nightlife, the barmaid’s expression is one of profound, melancholic disconnection and quiet isolation."
      }
    }
  },
  {
    id: "the-scream",
    image: "data/images/image_16.jpg",
    title: "The Scream",
    artist: "Edvard Munch",
    country: "Norway",
    year: "1893",
    movement: "Expressionism",
    medium: "Oil, tempera, pastel and crayon on cardboard",
    location: "National Gallery, Oslo",
    rating: 8.7,
    totalRatings: 14300,
    story: {
      killer: "Munch painted four versions of The Scream, and this one was stolen in 1994 by thieves who left a polite note saying 'Thanks for the poor security.'",
      axesText: {
        context: "The painting was inspired by a walk at sunset where Munch felt an 'infinite scream tear through nature.' The blood-red sky may have been caused by the distant eruption of Krakatoa.",
        craft: "Munch famously hid a tiny pencil inscription in the paint: 'Could only have been painted by a madman.' Infrared scans in 2021 proved the handwriting was Munch's own.",
        emotion: "Interestingly, the figure isn't screaming; it is covering its ears to block out the overwhelming shriek of nature, making it the ultimate universal symbol of modern existential anxiety."
      }
    }
  },
  {
    id: "birth-of-venus",
    image: "data/images/image_17.jpg",
    title: "The Birth of Venus",
    artist: "Sandro Botticelli",
    country: "Italy",
    year: "c. 1485-1486",
    movement: "Early Renaissance",
    medium: "Tempera on canvas",
    location: "Uffizi Gallery",
    rating: 9.0,
    totalRatings: 11200,
    story: {
      killer: "This is one of the very first large-scale paintings in Western art to depict a non-religious nude figure since classical antiquity.",
      axesText: {
        context: "Likely commissioned by the powerful Medici family, the model for Venus is thought to be Simonetta Vespucci, considered the most beautiful woman in Florence, who tragically died at age 22.",
        craft: "Botticelli painted on canvas instead of the traditional wood panel. He used dark outlines around figures, creating a flat, decorative appearance that prioritized poetic elegance over strict anatomical realism.",
        emotion: "Blending classical mythology with Christian ideals of divine love, the painting exudes an atmosphere of graceful purity, delicate melancholy, and ethereal beauty."
      }
    }
  },
  {
    id: "the-night-watch",
    image: "data/images/image_18.jpg",
    title: "The Night Watch",
    artist: "Rembrandt van Rijn",
    country: "Netherlands",
    year: "1642",
    movement: "Dutch Golden Age",
    medium: "Oil on canvas",
    location: "Rijksmuseum",
    rating: 9.1,
    totalRatings: 9800,
    story: {
      killer: "It's not actually a night scene - centuries of dirt and darkened varnish made it look like it was set at night until it was cleaned in the 1940s.",
      axesText: {
        context: "In 1715, the massive painting was moved to Amsterdam's Town Hall, and because it didn't fit the wall space, they literally cut pieces off all four sides to make it fit.",
        craft: "Rembrandt revolutionized group portraiture. Instead of lining up the militia in a static row, he painted them in dynamic action, using masterful chiaroscuro to draw the eye to the captain.",
        emotion: "The chaotic, overlapping movement and dramatic lighting give the scene an intense, monumental energy, capturing the bustling pride and power of the Dutch civic guards."
      }
    }
  },
  {
    id: "mona-lisa",
    image: "data/images/image_19.jpg",
    title: "Mona Lisa",
    artist: "Leonardo da Vinci",
    country: "Italy",
    year: "1503-1519",
    movement: "High Renaissance",
    medium: "Oil on poplar panel",
    location: "Louvre",
    rating: 8.9,
    totalRatings: 22000,
    story: {
      killer: "The painting only became the most famous in the world after it was stolen from the Louvre in 1911 by an Italian handyman who hid it in his apartment for two years.",
      axesText: {
        context: "Believed to depict Lisa Gherardini, Leonardo never actually delivered the portrait to the man who commissioned it; he kept obsessively working on it until his death in 1519.",
        craft: "Leonardo’s revolutionary 'sfumato' technique involved applying dozens of microscopic layers of translucent oil glazes, creating imperceptible transitions between colors and blurring the corners of her mouth.",
        emotion: "Because of how the blurred edges interact with your peripheral vision, she appears to smile when you look at her eyes, but the smile vanishes when you look directly at her lips, creating an endlessly captivating enigma."
      }
    }
  },
  {
    id: "ecce-homo",
    image: "data/images/image_20.jpg",
    title: "Ecce Homo (Monkey Christ)",
    artist: "Cecilia Giménez",
    country: "Spain",
    year: "2012",
    movement: "Amateur Restoration",
    medium: "Fresco",
    location: "Sanctuary of Mercy, Borja",
    rating: 2.1,
    totalRatings: 45000,
    story: {
      killer: "An elderly amateur restorer attempted to fix a peeling 1930s fresco of Jesus, accidentally turning him into what the internet dubbed 'Monkey Christ.'",
      axesText: {
        context: "The original fresco by Elías García Martínez was of minor artistic value. Giménez, an 81-year-old parishioner, took it upon herself to restore it without permission because she was upset it was flaking.",
        craft: "The restoration obliterated the original brushwork, replacing the crown of thorns and sorrowful expression with a blurry, simian-like blob of paint that ignores all anatomical structure.",
        emotion: "Despite being an objective artistic disaster, the 'Monkey Christ' became a viral sensation, drawing hundreds of thousands of tourists to the small town of Borja and raising massive funds for charity."
      }
    }
  },
  {
    id: "dogs-playing-poker",
    image: "data/images/image_21.jpg",
    title: "A Friend in Need (Dogs Playing Poker)",
    artist: "Cassius Marcellus Coolidge",
    country: "USA",
    year: "1903",
    movement: "Kitsch",
    medium: "Oil on canvas",
    location: "Private Collection",
    rating: 3.5,
    totalRatings: 8200,
    story: {
      killer: "This iconic image of dogs playing poker wasn't painted as fine art - it was originally commissioned as an advertising campaign for cigars.",
      axesText: {
        context: "Coolidge painted 16 variations of anthropomorphized dogs for Brown & Bigelow. It became a staple of working-class American decor, reproduced endlessly on calendars, mugs, and velvet tapestries.",
        craft: "While the technical execution of the oil painting is competent, the subject matter relies heavily on overt visual gags (like the bulldog slipping a card under the table) rather than subtle compositional depth.",
        emotion: "Dismissed by critics as the ultimate epitome of 'kitsch' and bad taste, it remains fiercely beloved by the public for its unapologetic silliness and working-class accessibility."
      }
    }
  },
  {
    id: "commedian",
    image: "data/images/image_22.jpg",
    title: "Comedian",
    artist: "Maurizio Cattelan",
    country: "Italy",
    year: "2019",
    movement: "Conceptual Art",
    medium: "Banana and duct tape",
    location: "Various (Replaceable)",
    rating: 4.2,
    totalRatings: 18000,
    story: {
      killer: "It's literally just a banana duct-taped to a wall, and three different editions of it sold for $120,000 to $150,000 each at Art Basel Miami Beach.",
      axesText: {
        context: "The piece sparked massive outrage and debate about the value of art. During the exhibition, a performance artist named David Datuna walked up, peeled the banana, and ate it in front of a crowd.",
        craft: "There is no physical craft involved by the artist; the buyer merely purchases a certificate of authenticity and a 14-page manual detailing the exact angle and height to tape a fresh banana.",
        emotion: "It functions as an aggressive, cynical prank on the art world, forcing viewers to feel either furious at the absurdity of wealth or amused by the perfect trolling of high-art institutions."
      }
    }
  }

];

// Add the generated community data to each painting
paintings.forEach(p => {
  p.criticRating = (Math.random() * 2.5 + 7).toFixed(1); // Critic scores between 7.0 and 9.5
  p.community = {
    average: p.rating,
    totalRatings: p.totalRatings,
    distribution: generateDistribution(p.rating, p.totalRatings),
    axes: {
      beauty: getAxisAvg(p.rating),
      emotion: getAxisAvg(p.rating),
      craft: getAxisAvg(p.rating),
      intrigue: getAxisAvg(p.rating),
      impact: getAxisAvg(p.rating)
    }
  };
});

fs.mkdirSync('data', { recursive: true });
fs.writeFileSync('data/paintings.js', 'window.PAINTINGS_DATA = ' + JSON.stringify(paintings, null, 2) + ';');
console.log('paintings.js created with ' + paintings.length + ' items.');
