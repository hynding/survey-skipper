Feature: Survey covers
  A survey can carry a fun cover picture for lists and its first page: the name of an illustration the app provides,
  or an image of its own.

  Scenario: A cover naming an illustration is kept through JSON
    Given a survey with the cover {"illustration": "rocket", "alt": "A rocket taking off"}
    Then the survey's cover is {"illustration": "rocket", "alt": "A rocket taking off"}
    And the covered survey survives a JSON round trip
    And the covered survey matches the published JSON Schema
    And linting the covered survey reports ""

  Scenario: A cover can be an image of the survey's own
    Given a survey with the cover {"src": "https://example.com/beach.jpg", "alt": ""}
    Then the covered survey survives a JSON round trip
    And the covered survey matches the published JSON Schema
    And linting the covered survey reports ""

  Scenario: Surveys without a cover leave it out of their JSON
    Given a survey with no cover
    Then the covered survey's JSON has no cover

  Scenario: Lint flags unsafe and incomplete covers
    Given a survey with the cover {"src": "javascript:alert(1)"}
    Then linting the covered survey reports "unsafe-media"
    Given a survey with the cover {"alt": "Nothing to show"}
    Then linting the covered survey reports "cover-shape"
    And the covered survey does not match the published JSON Schema
    Given a survey with the cover {"illustration": "rocket", "src": "rocket.png"}
    Then linting the covered survey reports "cover-shape"

  Scenario: Changing the cover shows up in a definition diff
    Given a survey with the cover {"illustration": "rocket"}
    Then diffing it against the cover {"illustration": "coffee"} reports "cover"
