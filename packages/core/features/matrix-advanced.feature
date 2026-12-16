Feature: Side-by-side scales, input grids, constant sum and assignment grids
  Heavier research tables: two scales per row, a box per row and column, numbers that must add up, and grids where
  each column is used once.

  Background:
    Given a table survey:
      """
      {
        "id": "research",
        "scales": { "sat": { "preset": "satisfaction-5" } },
        "questions": [
          { "id": "both", "type": "matrix", "required": true,
            "rows": [{ "value": "price", "text": "Price", "weight": 2 }, { "value": "speed", "text": "Speed" }],
            "groups": [
              { "id": "importance", "text": "How important?", "scale": { "preset": "importance-5" }, "optOut": "N/A" },
              { "id": "satisfaction", "text": "How satisfied?", "scale": "sat" },
              { "id": "points", "answers": [{ "value": "low", "score": 1 }, { "value": "high", "score": 3 }] }
            ] },
          { "id": "hours", "type": "matrix", "cell": "number", "validation": { "min": 0, "max": 24 },
            "rows": [{ "value": "phone" }, { "value": "laptop" }],
            "answers": [{ "value": "weekday" }, { "value": "weekend" }] },
          { "id": "split", "type": "matrix", "cell": "number", "required": true, "validation": { "sum": 100, "min": 0 },
            "rows": [{ "value": "a" }, { "value": "b" }, { "value": "c" }] },
          { "id": "places", "type": "matrix", "validation": { "uniqueColumns": true },
            "rows": [{ "value": "x" }, { "value": "y" }],
            "answers": [{ "value": 1, "text": "1st" }, { "value": 2, "text": "2nd" }] },
          { "id": "feel", "type": "matrix", "scale": { "from": 1, "to": 7 },
            "rows": [{ "value": "price", "text": "Cheap", "endText": "Expensive" }] }
        ]
      }
      """

  Scenario: Side-by-side scales take their columns from their own scales
    Then the columns of group "importance" on "both" are [1, 2, 3, 4, 5, "na"]
    And the columns of group "satisfaction" on "both" are [1, 2, 3, 4, 5]

  Scenario Outline: Answering advanced tables
    Then answering table question "<question>" with <value> gives "<result>"

    Examples:
      | question | value                                                                                                                                 | result   |
      | both     | {"price": {"importance": 5, "satisfaction": 2, "points": "high"}, "speed": {"importance": "na", "satisfaction": 4, "points": "low"}} | ok       |
      | both     | {"price": {"importance": 5, "satisfaction": 2, "points": "high"}, "speed": {"importance": 3}}                                      | required |
      | both     | {"price": {"importance": 9, "satisfaction": 2, "points": "high"}}                                                                   | option   |
      | both     | {"price": {"colour": 1}}                                                                                                            | option   |
      | both     | {"price": 3}                                                                                                                        | type     |
      | hours    | {"phone": {"weekday": 3, "weekend": 5.5}}                                                                                           | ok       |
      | hours    | {"phone": {"weekday": 30}}                                                                                                          | max      |
      | hours    | {"phone": {"weekday": "3"}}                                                                                                         | type     |
      | split    | {"a": 50, "b": 30, "c": 20}                                                                                                         | ok       |
      | split    | {"a": 50, "b": 30, "c": 10}                                                                                                         | sum      |
      | split    | {"a": 50, "b": 50}                                                                                                                  | required |
      | split    | {"a": 120, "b": -10, "c": -10}                                                                                                      | min      |
      | places   | {"x": 1, "y": 2}                                                                                                                    | ok       |
      | places   | {"x": 1, "y": 1}                                                                                                                    | duplicate|
      | feel     | {"price": 6}                                                                                                                        | ok       |

  Scenario: Side-by-side and input grids score, count and export per row and column
    Given table sessions that answer "both" with {"price": {"importance": 5, "satisfaction": 2, "points": "high"}, "speed": {"importance": "na", "satisfaction": 4, "points": "low"}}
    Then the score for "both" answered {"price": {"importance": 5, "satisfaction": 2, "points": "high"}, "speed": {"importance": "na", "satisfaction": 4, "points": "low"}} is 7
    And the table export has "both:price:importance" 5 and "both:speed:importance" "na"
    And the row stats of "both" row "speed.importance" are {"answered": 1, "distribution": {"na": 1}, "optOut": 1}

  Scenario: Groups, sums and right-hand labels survive saving and validate against the schema
    Then the saved survey validates against the JSON schema
    And reloading the saved survey gives group "importance" on "both" the columns [1, 2, 3, 4, 5, "na"]
    And the saved "both" group "importance" has no answers
