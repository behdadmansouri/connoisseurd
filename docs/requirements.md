# Connoisseurd 🎨 - Product Requirements

## Vision
A highly visual, engaging web application that lets users blind-rate famous paintings. It combines the aesthetic tracking of Letterboxd with the simple, addictive gut-reaction mechanics of a Neal.fun game.

## Core Philosophy
- **Blind-First**: Users must rate paintings purely on their gut reaction before seeing the artist, title, or context. The art speaks for itself.
- **Progressive Depth**: Explanations start with a punchy "Killer Sentence," expanding into deeper, axis-based context if the user wants it. No textbook dumps.
- **Premium Aesthetic**: The app must feel like a modern, high-end gallery. Dark/Light mode support, high-contrast typography, and smooth micro-animations.

## Feature Requirements (v0.x Series)

### Rating Mechanics
1. **Primary Rating**: 1-10 slider. Tactile, satisfying, and keyboard accessible (1-9).
2. **Advanced Axes**: Users can expand an optional panel to rate specific dimensions inspired by ACX taste experiments:
   - *Technical Skill / Craft*
   - *Beauty / Aesthetics*
   - *Emotion / Impact*
   - *Meaning / Intellectual*
   - *Originality / Intrigue*
   *(Note: These axes will be mapped exactly to ACX definitions and require tooltips for clarity).*

### Reveal & Community Comparison
1. **Scorecard**: The user's primary rating is directly compared to the simulated community average.
2. **Distribution Graph**: A beautiful, soft area chart (connected graph) showing the full normal distribution of community votes, rather than chunky horizontal or vertical bars.
3. **Advanced Axes Averages**: The user's advanced ratings are directly compared to the community's advanced averages.
4. **Content Highlighting**: The artist's name should be visually highlighted within the explanation text to make unfamiliar names (e.g., Gentileschi) easier to parse.

### Future/Backend Features (v1.0+)
1. **User Accounts**: Ability to log in and save taste profiles permanently.
2. **Algorithmic Feed**: Instead of purely random paintings, an algorithm serves paintings based on fame, personal taste, or "unseen" status.
3. **The "Letterboxd" Experience**: Ability to search for paintings users have seen in real life and log them to their profile.
