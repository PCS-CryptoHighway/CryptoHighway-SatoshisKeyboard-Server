(.routeDenetimi_2026_08_17.atananlar | keys) as $sicil
| [ to_entries[]
    | select(.value|type=="object")
    | select(.key != "routeDenetimi_2026_08_17")          # denetim blogu kendini olcmez
    | .key as $b
    | .value | to_entries[]
    | select(.value|type=="string")
    | select(.value | test("Reader";"i") or test("KARAR:") or test("SEC-") or test("ONERIM"))
    | select(.value | test("^CLOSED") | not)
    | "\($b).\(.key)"
    | select(. as $x | ($sicil | index($x)) == null)      # sicilde YOKSA acik kapidir
  ] as $acik
| if ($acik|length) == 0
  then "OK — sicile kayitli olmayan acik karar: 0   (sicil: \($sicil|length) kalem)"
  else "ACIK \($acik|length):\n  " + ($acik|join("\n  ")) end
