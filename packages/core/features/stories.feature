Feature: Choose-your-own-adventure stories
  Questions are scenes, answer options are choices that can lead straight to another scene or to an ending, and
  scenes, choices and endings can carry images, video and audio.

  Background:
    Given a story definition:
      """
      {
        "id": "cave",
        "mode": "story",
        "questions": [
          { "id": "start", "text": "You reach a cave.", "type": "single",
            "media": { "src": "scenes/cave.jpg", "alt": "A dark cave mouth" },
            "answers": [
              { "value": "enter", "text": "Go in", "goTo": "dark", "media": { "src": "choices/torch.png", "alt": "" } },
              { "value": "leave", "text": "Walk away", "end": "home" }
            ] },
          { "id": "dark", "text": "It is dark, {{context.name}}.", "type": "single",
            "media": [{ "src": "https://example.com/drip.mp3" }, { "src": "clips/bats.webm", "poster": "clips/bats.jpg", "loop": true }],
            "answers": [
              { "value": "left", "goTo": "treasure" },
              { "value": "right", "end": "lost" }
            ],
            "rules": [{ "if": { "==": [{ "var": "context.cheat" }, true] }, "goTo": "treasure" }] },
          { "id": "treasure", "text": "Gold!", "answers": [{ "value": "take", "end": "rich" }] }
        ],
        "endings": {
          "rich": { "title": "Rich", "text": "Well done, {{context.name}}.", "media": { "src": "endings/gold.png", "alt": "A pile of gold" } },
          "lost": { "title": "Lost in the dark" },
          "home": { "text": "You go home." }
        }
      }
      """

  Scenario: A choice leads to the scene it names
    Given a story session for "Ada"
    When the reader picks "enter"
    Then the reader is on "dark" reading "It is dark, Ada."

  Scenario: A choice can end the story on a named ending with its content
    Given a story session for "Ada"
    When the reader picks "enter"
    And the reader picks "left"
    And the reader picks "take"
    Then the story ended on "rich"
    And the ending content is {"name": "rich", "title": "Rich", "text": "Well done, Ada.", "media": [{"src": "endings/gold.png", "alt": "A pile of gold"}]}

  Scenario: Rules are checked before the choice's route
    Given a story session for "Ada" with context {"cheat": true}
    When the reader picks "enter"
    And the reader picks "right"
    Then the reader is on "treasure" reading "Gold!"

  Scenario: An ending without content still has its name, and unfinished sessions have none
    Given a story session for "Ada"
    Then there is no ending content yet
    When the reader picks "leave"
    Then the ending content is {"name": "home", "text": "You go home."}

  Scenario: Going back and choosing again takes the new route
    Given a story session for "Ada"
    When the reader picks "enter"
    And the reader picks "right"
    And the reader goes back
    And the reader picks "left"
    Then the reader is on "treasure" reading "Gold!"

  Scenario: Media written as one item becomes a list and its type is inferred
    Then the media types on "dark" are "audio, video"
    And the media types on "start" are "image"
    And the definition survives a JSON round trip
    And the story definition matches the published JSON Schema

  Scenario: Choice routes appear in the graph and in path simulation
    Then the story's graph edges from "start" are "option enter -> dark, option leave -> end:home"
    And the story's simulated endings are "home, lost, rich"

  Scenario: Multiple choice follows the first picked option, in option order, that has a route
    Given a definition with a routed multiple choice question
    When the respondent picks ["c", "b"]
    Then the reader is on "from-b" reading "B"

  Scenario: Media sources must be safe to put in a page
    Then these media sources are safe: "a.png, /img/a.png, https://x.test/a.mp4, data:image/png;base64,AAA, data:video/mp4;base64,AAA"
    And these media sources are unsafe: "javascript:alert(1), java\tscript:alert(1), data:text/html;base64,AAA, data:image/svg+xml;base64,AAA, ftp://x.test/a.png"
    And linting the definition {"questions": [{"id": "a", "media": {"src": "javascript:alert(1)"}, "answers": [{"value": 1, "media": {"src": "x.png", "poster": "data:text/html,x"}}]}]} finds "unsafe-media, unsafe-media"

  Scenario: Lint checks choice routes and ending names
    Then linting the definition {"questions": [{"id": "a", "answers": [{"value": 1, "goTo": "nope"}, {"value": 2, "goTo": "a", "end": "x"}]}]} finds "unknown-target, rule-shape"
    And linting the definition {"endings": {"won": {}}, "questions": [{"id": "a", "answers": [{"value": 1, "end": "won"}, {"value": 2, "end": "typo"}], "rules": [{"if": false, "end": "other"}]}]} finds "unknown-ending, unknown-ending"

  Scenario: The definition diff reports changed media, routes and endings
    Then diffing the story against one where "enter" goes to "treasure" and "rich" has no media reports "endings, option.goTo"
