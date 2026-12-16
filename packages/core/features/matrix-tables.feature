Feature: Matrix and table questions
  Matrix questions take their columns from a scale (a preset, a range of numbers, or a named scale shared by several
  questions), can set an opt-out column apart, label the ends of the scale, shuffle their rows, and ask for some rows
  rather than all.

  Background:
    Given a table survey:
      """
      {
        "id": "flight",
        "scales": {
          "agree": { "preset": "agree-5", "optOut": "Not sure" }
        },
        "questions": [
          { "id": "rate", "type": "matrix", "required": true,
            "text": "Please rate the following aspects of your flight.",
            "scale": { "preset": "numeric", "from": 1, "to": 5, "startLabel": "Very bad", "endLabel": "Very good" },
            "optOut": "No answer",
            "rows": [{ "value": "booking", "text": "Booking" }, { "value": "seat", "text": "Seat comfort" },
                     { "value": "staff", "text": "Personnel" }, { "value": "food", "text": "Food" },
                     { "value": "arrival", "text": "Arrival" }],
            "translations": { "fr": { "rows": { "food": "Repas" }, "scale": { "startLabel": "Très mauvais" } } },
            "rules": [{ "if": { "<=": [{ "var": "answers.rate.food" }, 2] }, "goTo": "why" }] },
          { "id": "agree", "type": "matrix", "scale": "agree", "randomizeRows": true, "validation": { "minRows": 2 },
            "rows": [{ "value": "a" }, { "value": "b" }, { "value": "c" }, { "value": "d" }, { "value": "other", "fixed": true }] },
          { "id": "scored", "type": "matrix", "optOut": "N/A",
            "answers": [{ "value": 1, "score": 1 }, { "value": 2, "score": 2 }],
            "rows": [{ "value": "x", "weight": 2 }, { "value": "y" }] },
          { "id": "why", "type": "text" }
        ]
      }
      """

  Scenario: A numeric scale makes the columns, with the opt-out column last
    Then the columns of "rate" are [1, 2, 3, 4, 5, "na"]
    And the opt-out columns of "rate" are ["na"]
    And the scale labels of "rate" are {"startLabel": "Very bad", "endLabel": "Very good"}

  Scenario: A named scale is shared from the definition
    Then the columns of "agree" are [1, 2, 3, 4, 5, "na"]
    And the column texts of "agree" start with "Strongly disagree, Disagree"

  Scenario: Columns made from a scale are not written out when saved
    Then the saved "rate" has no answers but keeps its scale and opt-out
    And the saved survey validates against the JSON schema
    And reloading the saved survey gives "rate" the columns [1, 2, 3, 4, 5, "na"]

  Scenario Outline: Answering a scaled matrix
    Then answering table question "<question>" with <value> gives "<result>"

    Examples:
      | question | value                                                                    | result   |
      | rate     | {"booking": 4, "seat": 4, "staff": 4, "food": 3, "arrival": 5}           | ok       |
      | rate     | {"booking": "na", "seat": 4, "staff": 4, "food": 3, "arrival": 5}        | ok       |
      | rate     | {"booking": 6, "seat": 4, "staff": 4, "food": 3, "arrival": 5}           | option   |
      | rate     | {"booking": 4}                                                           | required |
      | agree    | {"a": 1}                                                                 | minRows  |
      | agree    | {"a": 1, "other": "na"}                                                  | ok       |

  Scenario: Rules read a row of a numeric scale
    Given a table session that rates {"booking": 4, "seat": 4, "staff": 4, "food": 2, "arrival": 5}
    Then the table session is on "why"

  Scenario: Shuffled rows keep the same order for a session, and fixed rows stay put
    Given a table session with seed 7
    Then the rows of "agree" are shuffled the same way twice, with "other" last

  Scenario: Rows and scale labels are translated
    Given a table session in "fr"
    Then the row text of "food" on "rate" is "Repas"
    And the scale labels of "rate" in the session are {"startLabel": "Très mauvais", "endLabel": "Very good"}

  Scenario: Matrix columns score per row times the row's weight, and opt-out columns score nothing
    Then the score for "scored" answered {"x": 2, "y": 1} is 5
    And the score for "scored" answered {"x": 2, "y": "na"} is 4

  Scenario: Lint catches scale mistakes
    Then linting a question with scale "nope" reports "unknown-scale"
    And linting a question with scale {"preset": "stars-10"} reports "unknown-scale"
    And linting a question with scale {"from": 1, "to": 5, "step": 0} reports "scale-shape"
    And linting a question with answers [{"value": "na", "optOut": true, "score": 3}] reports "scale-shape"

  Scenario: Lint knows that a condition can read one row of a matrix answer
    Then linting the table survey reports no "unknown-reference"
