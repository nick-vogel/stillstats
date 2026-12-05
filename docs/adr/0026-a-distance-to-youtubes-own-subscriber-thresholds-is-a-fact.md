# A distance to one of YouTube's own subscriber thresholds is a fact, not a target

The Subscribers card shows, under the subscriber total, how many subscribers the channel still needs to reach the next of YouTube's own subscriber thresholds (stillstats#153). That distance is a fact about the channel, not "a grade, a target or a rank" in ADR 0011's sense. YouTube sets the thresholds, YouTube gives the total, and the line only subtracts one from the other, which is simple arithmetic on the channel's own numbers under ADR 0013. ADR 0011 stands in full: the line passes it only while every condition below holds.

1. The thresholds are a closed list of five: 1,000 subscribers, then the four Creator Awards' plaques, Silver at 100,000, Gold at 1,000,000, Diamond at 10,000,000 and Red Diamond at 100,000,000. The line names the smallest one above the total.
2. The distance is a plain one: the threshold minus the total as YouTube's API gives it, rounded. From 1,000 it reads in the locale's compact notation after a tilde, as "~12.4K to a Silver plaque", since YouTube rounds the total down to three significant figures and the distance is no sharper than the total. Under 1,000 it is exact, as "412 to 1,000 subscribers".
3. The card carries no progress bar, no percentage, no pace and no date projection, no note about award eligibility or YouTube's review, and no link to the awards page.
4. Passing a threshold shows no banner, toast, animation or email. The line names the next threshold on the next read, and nothing remembers the one passed.
5. Past 100,000,000 there is no line, and nothing takes its place.

A threshold Stillstats invents, 10,000 or 500,000 for example, would be a target the product sets for the creator, which ADR 0011 refuses, and it is refused here. So is any threshold YouTube does not publish as a subscriber threshold of its own. A later change that breaks one of these conditions is a breach of ADR 0011, not a change to this ADR.

The first threshold names only the count, "to 1,000 subscribers", and not the YouTube Partner Program. The program also asks for 4,000 qualified watch hours in the last 12 months or 10 million qualified Shorts views in the last 90 days, so a line that named the program would be an eligibility note, which condition 3 rules out. The plaques are named because the plaque is what YouTube attaches to each of the other four thresholds, and the name tells the creator whose threshold it is.

The sources, read on 2026-12-04:

- YouTube Creator Awards, https://support.google.com/youtube/answer/7682560, no update date shown. Silver: "When you reach 100,000 subscribers". Gold: "When you reach 1,000,000 subscribers". Diamond: "When you reach 10,000,000 subscribers". Red Diamond: "When you reach 100,000,000 subscribers". The page adds "Each channel is carefully reviewed to make sure the criteria is met", the review condition 3 keeps off the card.
- YouTube Partner Program overview and eligibility, https://support.google.com/youtube/answer/72851, no update date shown: "Get 1,000 subscribers with 4,000 qualified watch hours in the last 12 months" or "Get 1,000 subscribers with 10 million qualified Shorts views in the last 90 days".
- The YouTube Data API revision history, https://developers.google.com/youtube/v3/revision_history, the entry of September 10, 2019: "subscriber counts returned by the YouTube Data API Service are rounded down to three significant figures", for subscriber counts greater than 1,000.
