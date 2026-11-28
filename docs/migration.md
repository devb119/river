# Workbook migration verification

Source worksheet **Daily Input**, rows with recorded dates. The source workbook is read-only.

- 78 recorded sessions and 76 distinct dates, from 27 November 2025 through 22 November 2026.
- 11 players and 705 recorded appearances, including 66 break-even entries.
- Player totals, appearances, wins, losses, decisive win rates, extreme results and mean results match the workbook's **Summary** values within their reported precision.
- Both repeated dates are retained. No amounts were adjusted to balance the ledger.

| Player | Net result | Sessions | Wins | Losses | Break-even |
| --- | ---: | ---: | ---: | ---: | ---: |
| Anh Tâm | +2,216.60 | 69 | 43 | 20 | 6 |
| Anh Hải | +588.30 | 55 | 33 | 9 | 13 |
| Hiếu | +167.70 | 63 | 31 | 24 | 8 |
| Hưng | +126.73333333 | 67 | 41 | 23 | 3 |
| Ken | +104.50 | 75 | 38 | 32 | 5 |
| Trình | +39.00 | 43 | 17 | 13 | 13 |
| Tống Anh | +8.50 | 40 | 21 | 17 | 2 |
| Dũng | −385.50 | 61 | 22 | 35 | 4 |
| Anh Việt | −442.06666667 | 76 | 31 | 43 | 2 |
| Đức Anh | −468.16666667 | 78 | 35 | 36 | 7 |
| Anh Hùng | −2,006.00 | 78 | 33 | 42 | 3 |

## Accounting flags

| Date | Worksheet row | Recomputed net | Source Double check | Cached Pot | Movement |
| --- | ---: | ---: | --- | ---: | ---: |
| 11 Dec 2025 | 4 | +40.70 | OK | 416.40 | 375.70 |
| 9 Mar 2026 | 21 | −1.00 | OK | 256.60 | 257.60 |
| 22 Mar 2026 | 23 | −0.10 | OK | 294.40 | 294.50 |
| 1 Apr 2026 | 25 | +50.00 | OK | 724.00 | 674.00 |
| 24 Jul 2026 | 55 | −140.00 | OK | 900.00 | 760.00 |

The `Pot` formula in `O2` is `IF(A2="","",SUMIF(B2:L2,">0")*2)`. It doubles positive results. Across populated rows, the 24 July 2026 cached Pot is 900.00, while its formula evaluates to 620.00, and four cached net amounts differ from the recomputed raw net. The application shows financial movement as the sum of absolute results and preserves available cached values as source metadata.

