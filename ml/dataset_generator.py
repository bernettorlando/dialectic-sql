"""
Compositional Multi-Style SQL Socratic Reasoning Dataset Generator (v3: English + Hinglish + Tanglish).

Generates multi-style (standard English, concise, noisy/typo student English,
Hinglish, and Tanglish) training and strictly held-out validation pairs for the
custom DialecticSqlCrossEncoder ONNX model.
"""

from __future__ import annotations

import json
import random
from dataclasses import dataclass
from pathlib import Path
from typing import List, Tuple


@dataclass
class ConceptSpec:
    id: str
    references: List[str]
    positives_train: List[str]
    positives_val: List[str]
    contradictions_train: List[str]
    contradictions_val: List[str]


VAGUE_BLUFFS_TRAIN = [
    # English
    "because of how sql works",
    "sql just does it like that",
    "it is faster and more optimized",
    "because the database filters it out",
    "that is just the rule in sql",
    "not sure maybe because of the table",
    "because of the query structure",
    "it skips those automatically",
    "for better performance",
    "because the join removes it",
    "i think sql ignores it",
    "maybe something with null",
    "sql does not allow that",
    "it just works better this way",
    "because of syntax rules",
    "because it filters rows",
    "because of grouping",
    "because of the index",
    "it depends on the data",
    "maybe because of order",
    "i guess the query planner changes it",
    "because sql handles it internally",
    "it is just cleaner syntax",
    "the engine decides that automatically",
    # Hinglish
    "pata nahi shayad sql rule hai",
    "bas aise hi hota hai sql me",
    "kyunki query fast ho jaati hai",
    "database automatically drop kar deta hai",
    # Tanglish
    "theriyala pa sql appadi thaan work aagum",
    "enaku theriyathu sql rule appadi thaan",
    "summa database automatic ah filter pannidum",
    "query fast ah run aagum adhanala thaan",
    "sql la appadi thaan nadakkum",
    "theriyala maybe table problem irukum",
    "database ulla epdiyo handle pannikum",
    "syntax appadi thaan iruku",
    "performance nalla irukum nu nenaikiren",
    "automatic ah skip pannidum pola",
]

VAGUE_BLUFFS_VAL = [
    "because sql behaves that way by default",
    "just how databases work internally",
    "probably for optimization reasons",
    "not really sure maybe a sql limitation",
    "shayad database apne aap hata deta hai",
    "because of the clause in the query",
    "it makes execution faster",
    "sql rejects it automatically",
    "idk sql just does that",
    "theriyala pa sql appadi thaan work aagum",
    "enaku sariya theriyala sql automatic ah pannum",
    "summa query speed kaga appadi irukum",
]


CONCEPTS: List[ConceptSpec] = [
    # 1. NULL != 'paid' -> UNKNOWN
    ConceptSpec(
        id="null_unknown",
        references=[
            "Comparing any value to NULL using != evaluates to UNKNOWN instead of TRUE in three-valued logic.",
            "WHERE filters out both FALSE and UNKNOWN rows, keeping only rows where the predicate is strictly TRUE.",
            "Because NULL means unknown, NULL != 'paid' yields UNKNOWN rather than TRUE and WHERE drops the row.",
        ],
        positives_train=[
            "null != paid evaluates to unknown instead of true and where only keeps true rows",
            "comparing null with != gives unknown not true so where drops order 105",
            "in sql 3 valued logic null != paid is unknown so where filters it out",
            "null means missing/unknown so comparing it with != returns unknown and where removes unknown",
            "because null is unknown status != paid is neither true nor false it is unknown",
            "where keeps only strictly true rows and null != paid becomes unknown",
            "null ke saath != compare karne par unknown aata hai true nahi isliye where row hata deta hai",
            "null unknown hota hai to null != paid true nahi banta aur where sirf true rows rakhta hai",
            "any equality or inequality check on null returns unknown or null not true",
            "bcz null is unknown value null != paid evaluates to unknown so where excludes it",
            "since null represents an unknown value != cannot return true and where discards unknown",
            "you must use is null because != with null yields unknown which where drops",
            "three valued logic makes null != paid unknown and where drops both false and unknown",
            "null comparison gives unknown not true so order 105 is excluded by where",
            "null != paid returns unknown so where rejects that row",
            "comparing anything to null with != gives unknown and where only passes true",
            "status != paid is unknown when status is null so where filters out the row",
            "null is not equal to anything including != which produces unknown not true",
            # Tanglish
            "null oda != compare panna unknown thaan varum true varathu so where andha row ah drop pannidum",
            "sql la three valued logic iruku so null != paid unknown aagum, where true rows mattum thaan vachukum",
            "null na unknown value so status != paid true illa unknown varum adhanala order 105 poyidum",
            "where true ah irukura rows mattum edukkum, null != paid unknown varradhunala drop aagum",
        ],
        positives_val=[
            "in three valued logic comparing null to paid produces unknown and where filters out unknown rows",
            "null != paid true nahi deta unknown deta hai so where usko drop kar deta hai",
            "null is unknown so != gives unknown instead of true and where only passes true",
            "status != paid evaluates to unknown on null rows so they are dropped",
            "null != paid compare panna unknown varum true varathu so where drop pannidum",
        ],
        contradictions_train=[
            "null != paid evaluates to true so the row is kept",
            "sql treats null as an empty string or zero so empty string != paid is true",
            "null equals null is true and null != paid is true",
            "where keeps unknown rows automatically",
            "null is just blank text like empty string so it matches != paid",
            "where always deletes every row with null even if you use is null",
            "not (status = paid) flips unknown into true and rescues the null row",
            "null != paid true hota hai kyunki null paid ke barabar nahi hai",
            "null behaves like 0 or empty string in sql comparisons",
            "comparing null with != returns true in sql",
            # Tanglish
            "null != paid true aagum so andha row varum",
            "sql null ah empty string illa zero madhiri treat pannum",
            "not potta unknown true ah maaridum so null row thirumba varum",
        ],
        contradictions_val=[
            "null != paid returns true because null is not equal to paid",
            "wrapping in not() turns unknown into true so null rows come back",
            "sql treats null like an empty string",
            "null != paid true thaan varum kyunki null paid illa",
        ],
    ),
    # 2. NOT IN with NULL poisons AND chain
    ConceptSpec(
        id="not_in_null_poison",
        references=[
            "NOT IN expands to an AND chain of != comparisons like emp_id != 10 AND emp_id != 13 AND emp_id != NULL.",
            "Because manager_id contains NULL, emp_id != NULL is UNKNOWN, and TRUE AND UNKNOWN evaluates to UNKNOWN for every row.",
            "A single NULL inside a NOT IN subquery poisons the entire predicate to UNKNOWN and returns zero rows.",
        ],
        positives_train=[
            "not in expands to an and chain like id != 10 and id != 13 and id != null and true and unknown is unknown for every row",
            "a single null in manager_id makes emp_id != null unknown which poisons the whole not in and returns 0 rows",
            "because not in checks != against every value including null every row becomes unknown and where drops all rows",
            "manager_id contains null so not in does != null which evaluates to unknown and true and unknown is unknown",
            "one null inside the subquery poisons not in because x != null is unknown for every employee",
            "not in me ek bhi null ho to != null unknown ban jaata hai aur poora and chain unknown ho kar 0 rows aate hai",
            "subquery returns null from ananya so emp_id != null is unknown making the whole not in unknown for all rows",
            "not in is equivalent to != 10 and != 13 and != null since != null is unknown zero rows survive",
            "true and unknown evaluates to unknown so every employee fails the not in predicate",
            "null inside not in list turns every comparison chain into unknown so 0 rows are returned",
            "since ananya has manager_id null every emp_id != null is unknown and and-ing with unknown drops all rows",
            "not in evaluates != against every element with and so one null makes the whole result unknown",
            # Tanglish
            "not in la oru null irundhaalum emp_id != null unknown aagi moththa and chain um unknown aagum so 0 rows varum",
            "subquery la manager_id null varradhunala true and unknown unknown aagi ella rows um drop aagum",
            "not in != and chain ah expand aagum so oru null vandha zero rows thaan return aagum",
        ],
        positives_val=[
            "because manager_id has a null not in expands to != null which makes the entire and chain unknown for every row",
            "ek null manager_id ki wajah se != null unknown ho jata hai so not in 0 rows return karta hai",
            "a single null poisons not in since true and unknown becomes unknown for all rows",
            "not in la oru null irundha != null unknown aagi moththa result um 0 rows varum",
        ],
        contradictions_train=[
            "not in ignores null values automatically and returns non-managers",
            "the subquery returned empty rows or threw a syntax error",
            "not in expands to an or chain so true or unknown becomes true",
            "not in skips nulls just like not exists does",
            "because ananya is null the subquery crashes with a runtime error",
            "null inside not in is simply skipped by sql",
            # Tanglish
            "not in null ah automatic ah ignore pannidum",
            "not in or chain use pannum so null problem varathu",
            "subquery empty ah iruku illa syntax error varum",
        ],
        contradictions_val=[
            "not in safely ignores null values in the subquery list",
            "not in uses or between values so null does not affect it",
            "not in null values ah skip pannidum",
        ],
    ),
    # 3. WHERE runs before SELECT, ORDER BY runs after SELECT
    ConceptSpec(
        id="where_before_select",
        references=[
            "SQL logically executes FROM and WHERE before SELECT, so the alias net_amount does not exist yet when WHERE runs.",
            "ORDER BY executes after SELECT, so the computed alias net_amount is already available to sort by.",
            "WHERE runs earlier than SELECT in logical execution order, whereas ORDER BY runs after SELECT.",
        ],
        positives_train=[
            "where runs before select so the alias net_amount is not created yet while order by runs after select",
            "logical execution order is from where select order by so select aliases do not exist during where",
            "select executes after where therefore where cannot see net_amount but order by executes after select so it can",
            "at the time where executes select has not run yet so the alias net_amount is undefined and order by runs last after select",
            "where select se pehle chalta hai isliye alias net_amount tab tak bana nahi hota aur order by select ke baad chalta hai",
            "from and where run before select defines column aliases whereas order by runs after select",
            "net_amount is defined in select which happens after where so where errors while order by sees it",
            "because sql evaluates from where select order by aliases only exist after select",
            "where executes earlier than select so alias does not exist yet and order by runs at the end after select",
            "select runs after where so net_amount is not in scope in where only in order by",
            "order by executes after select has computed aliases while where executes before select",
            "when where runs select has not created net_amount yet but order by runs after select",
            # Tanglish
            "where select ku munnadi run aagum so net_amount alias appo create aagi irukathu, ana order by select ku apram run aagum",
            "sql execution order from -> where -> select -> order by so where la alias use panna mudiyathu, order by la mudiyum",
            "select apram thaan alias create aagum, where adhuku munnadi run aaguradhunala error varum, order by last la run aagum",
        ],
        positives_val=[
            "where executes before select so net_amount is not defined yet while order by runs after select",
            "sql me where pehle chalta hai aur select baad me isliye where alias nahi dekh sakta par order by dekh sakta hai",
            "select aliases are created after where finishes so only order by can reference them",
            "where select ku munnadi run aagum so alias irukathu, order by select ku apram run aagum",
        ],
        contradictions_train=[
            "sql executes top to bottom starting with select first",
            "select runs before where so net_amount already exists during where",
            "order by runs before select and where runs after select",
            "where executes after select in sql execution order",
            "select pehle chalta hai aur where uske baad chalta hai",
            "sql evaluates select first then from then where",
            # Tanglish
            "select first run aagum apram thaan where run aagum",
            "sql top to bottom select la irundhu start aagum",
            "where select ku apram thaan execute aagum",
        ],
        contradictions_val=[
            "sql reads and executes select first from top to bottom before where",
            "where runs after select in logical sql order",
            "select munnadi run aagum where apram run aagum",
        ],
    ),
    # 4. LEFT JOIN pads unmatched rows with NULL
    ConceptSpec(
        id="left_join_null_pad",
        references=[
            "After the LEFT JOIN runs, Kavya has a row where all columns from orders including o.status are NULL.",
            "LEFT JOIN preserves unmatched customers like Kavya and fills missing right-table columns with NULL.",
            "Unmatched left-table rows survive LEFT JOIN with NULL-padded columns from orders.",
        ],
        positives_train=[
            "left join keeps kavya with o.status = null and o.order_id = null because she has no orders",
            "after left join unmatched customers like kavya get a row padded with null values for orders columns",
            "kavya has 0 orders so left join creates a row with null in o.status",
            "left join preserves every customer and fills missing order columns with null",
            "left join ke baad kavya ke liye o.status aur o.order_id null ho jaate hai",
            "unmatched left rows get null padded on the right side after left join",
            "kavya stays after left join with null for orders.status",
            "for customers with no matching orders left join sets o.status to null",
            "left join puts null in o.status when there is no matching order",
            "right after left join kavya is still there with null order columns",
            "left join emits a row for kavya with order_id null and status null",
            "customers with zero orders are kept by left join with nulls in all order columns",
            # Tanglish
            "left join apram kavya ku order illadhathunala o.status aur o.order_id null ah varum",
            "kavya ku 0 orders so left join ava row ah vachukitu orders columns la null fill pannum",
            "left join unmatched customers ah keep pannum with o.status = null",
        ],
        positives_val=[
            "left join retains kavya and fills her orders columns like o.status with null",
            "kavya ka koi order nahi hai so left join o.status me null daal deta hai",
            "unmatched customer rows have null in o.status right after left join",
            "left join apram kavya ku o.status null varum because ava ku order illa",
        ],
        contradictions_train=[
            "left join drops kavya immediately because she has no matching order",
            "left join only keeps matching rows from both tables",
            "left join sets o.status to empty string or paid for kavya",
            "kavya is removed by the left join itself before where runs",
            "left join discards unmatched left rows",
            # Tanglish
            "left join eh kavya ah drop pannidum because match illa",
            "left join matching rows mattum thaan vachukum",
        ],
        contradictions_val=[
            "left join immediately removes unmatched customers with zero orders",
            "left join behaves like inner join and drops kavya during the join",
            "left join la match illana udane kavya drop aagidum",
        ],
    ),
    # 5. WHERE runs AFTER LEFT JOIN and kills NULL rows
    ConceptSpec(
        id="where_after_left_join",
        references=[
            "WHERE executes after the LEFT JOIN and evaluates NULL = paid to UNKNOWN, filtering out Kavya and effectively turning the LEFT JOIN into an INNER JOIN.",
            "Because WHERE runs after the LEFT JOIN, o.status = paid rejects Kavya's NULL row and eliminates her.",
            "Post-join WHERE filters out NULL-padded rows from a LEFT JOIN, converting it into an INNER JOIN.",
        ],
        positives_train=[
            "where runs after the left join and rejects null = paid because it is unknown dropping kavya like an inner join",
            "because where executes after join o.status = paid fails on kavya null row and filters her out",
            "where evaluates after the left join sees o.status is null gets unknown and removes kavya",
            "putting o.status = paid in where runs post-join and eliminates unmatched null rows turning left join into inner join",
            "where join ke baad chalta hai aur null = paid unknown hone ki wajah se kavya ki row hata deta hai",
            "where filters the joined result after left join so null = paid is not true and kavya disappears",
            "since where executes after left join null = paid evaluates to unknown and drops kavya",
            "post-join where clause discards the null-padded row converting left join to inner join",
            "where runs after join and drops rows where o.status is null because null = paid is unknown",
            "after left join runs where checks o.status = paid which fails for null and eliminates kavya",
            "left join keeps kavya with o.status = null then where runs after the join and filters out null = paid because it evaluates to unknown",
            "where executes after left join so null = paid fails and drops kavya turning it into an inner join",
            # Tanglish
            "where left join ku apram run aagum so null = paid unknown aagi kavya row drop aagum, idhu inner join madhiri aagidum",
            "join ku piragu where execute aaguradhunala kavya oda o.status = null filter out aagidum",
            "left join apram kavya ku o.status null varum, where join ku apram run aagum so null = paid unknown aagi kavya drop aagum",
            "where post join la run aagi null = paid fail aaguradhunala kavya ah remove pannidum",
        ],
        positives_val=[
            "where executes after left join so null = paid evaluates to unknown and filters kavya out",
            "where left join ke baad run hota hai aur null = paid fail hone se kavya drop ho jaati hai",
            "because where runs post-join it discards kavya null row making it act like an inner join",
            "where join ku apram run aagum so null = paid unknown aagi kavya poyidum",
        ],
        contradictions_train=[
            "where runs before the left join and filters the orders table first",
            "where filters orders before joining so customers are untouched",
            "where executes before join in sql",
            "where left join se pehle chalta hai aur orders filter karta hai",
            "where keeps kavya null row because it was a left join",
            "where evaluates before the on clause",
            "because where runs before the join it removes customers early",
            "where runs first before left join happens",
            # Tanglish directional traps! (munnadi = before!)
            "where join ku munnadi run aagum so orders filter pannidum",
            "where left join ku munnadi execute aagi orders ah filter pannum",
            "first where run aagum apram thaan left join nadakkum",
            "where munnadi run aaguradhunala customers early ah drop aagum",
            "where on clause ku munnadi evaluate aagum",
        ],
        contradictions_val=[
            "where filters the orders table before the left join happens",
            "where runs before join so it removes orders early",
            "where join se pehle chalta hai",
            "where join ku munnadi run aagum so orders filter pannidum",
            "first where run aagum piragu thaan join nadakkum",
        ],
    ),
    # 6. COUNT(*) vs COUNT(col)
    ConceptSpec(
        id="count_star_vs_col",
        references=[
            "COUNT(*) counts all rows in the group regardless of NULLs, and Kavya has 1 NULL-padded row from the LEFT JOIN.",
            "COUNT(o.order_id) only counts non-NULL values of o.order_id, and since Kavya has o.order_id = NULL, it returns 0.",
            "COUNT(*) counts every row including NULL rows (1 for Kavya), while COUNT(column) ignores NULLs (0).",
        ],
        positives_train=[
            "count(*) counts all rows in the group including kavya null row giving 1 while count(o.order_id) skips null and gives 0",
            "count(*) counts rows regardless of nulls so kavya gets 1 whereas count(column) only counts non-null values giving 0",
            "kavya has 1 null-padded row so count(*) returns 1 but o.order_id is null so count(o.order_id) ignores nulls and returns 0",
            "count(*) counts every row even with nulls while count(o.order_id) ignores null values",
            "count(*) saari rows count karta hai null wali bhi so 1 aata hai aur count(o.order_id) null skip karta hai so 0 aata hai",
            "count(*) counts the 1 row produced by left join and count(o.order_id) skips null order_ids returning 0",
            "count(col) ignores nulls whereas count(*) counts all rows including null rows",
            "because left join gives kavya 1 row with order_id null count(*) is 1 and count(o.order_id) is 0",
            "count(*) counts rows (1 for kavya) while count(o.order_id) only counts non-null order_ids (0)",
            "count(*) includes kavya 1 null-padded row whereas count(o.order_id) skips null values and gives 0",
            # Tanglish
            "count(*) ella rows um null irundhaalum count pannum so kavya ku 1 varum, ana count(o.order_id) null ah skip pannum so 0 varum",
            "kavya ku 1 null row iruku so count(*) 1 tharum, count(o.order_id) non-null values mattum count pannum so 0 varum",
            "count(*) null row ah serthu count pannum (1), count(column) null ah ignore pannum (0)",
        ],
        positives_val=[
            "count(*) counts every row including kavya null-padded row (1) while count(o.order_id) skips nulls (0)",
            "count(*) null row ko bhi count karta hai (1) jabki count(o.order_id) null ko ignore karta hai (0)",
            "count(*) counts rows regardless of null and count(column) only counts non-null values",
            "count(*) null row aiyum count panni 1 kudukum, count(o.order_id) null skip panni 0 kudukum",
        ],
        contradictions_train=[
            "count(*) and count(o.order_id) always return the exact same result",
            "count(*) ignores null rows and returns 0 for kavya",
            "count(o.order_id) counts null values as 1 while count(*) skips them",
            "the only difference between count(*) and count(col) is speed",
            "count(1) returns 0 for kavya because it skips nulls",
            "count(*) skips null rows automatically",
            # Tanglish
            "count(*) um count(o.order_id) um eppavum same answer thaan tharum",
            "count(*) null rows ah skip pannidum so 0 varum",
            "rendukum speed mattum thaan difference",
        ],
        contradictions_val=[
            "count(*) skips null rows while count(col) includes them",
            "count(*) and count(column) give identical numbers only performance differs",
            "count(*) um count(col) um same result thaan varum",
        ],
    ),
    # 7. NOT EXISTS survives NULLs
    ConceptSpec(
        id="not_exists_two_valued",
        references=[
            "EXISTS returns a strict boolean TRUE or FALSE based only on whether the subquery returns at least one matching row, never UNKNOWN.",
            "Inside the subquery, NULL = e.emp_id is UNKNOWN so the inner WHERE skips Ananya's row, leaving 0 rows for non-managers so NOT EXISTS evaluates to TRUE.",
            "NOT EXISTS is two-valued and skips NULL comparisons inside the inner WHERE without poisoning the result.",
        ],
        positives_train=[
            "exists is strictly two-valued true or false and the inner where drops null = emp_id rows returning 0 rows so not exists is true",
            "inside the subquery null = emp_id is unknown so the inner where skips that row instead of poisoning an and chain",
            "not exists only checks if at least one matching row exists so null rows fail the inner equality check and are skipped leaving 0 rows",
            "not exists kabhi unknown nahi hota sirf true ya false deta hai inner where null row ko skip kar deta hai so non-managers ke liye 0 rows aati hai aur not exists true ho jaata hai",
            "inner where discards the null manager_id row leaving zero rows from the subquery so not exists returns true",
            "exists only checks whether any row survives the subquery so nulls simply fail to match and never poison the outer query",
            "unlike not in not exists tests row existence boolean true/false and skips non-matching null rows inside the inner where",
            "subquery returns no rows for non-managers because null = emp_id is dropped by inner where making not exists true",
            "not exists evaluates to true when the inner subquery produces 0 matching rows and null rows are silently dropped by inner where",
            # Tanglish
            "not exists eppavum true illa false mattum thaan tharum unknown varathu; inner where null row ah skip pannidum so 0 rows vandha not exists true aagum",
            "subquery ulla null = emp_id fail aagi ananya row drop aagidum, so matching rows 0 irundha not exists cleanly true aagum",
        ],
        positives_val=[
            "inner where skips null manager_id rows so the subquery returns 0 rows and not exists cleanly evaluates to true",
            "not exists sirf check karta hai ki koi matching row hai ya nahi null row inner where me drop ho jaati hai aur poison nahi karti",
            "exists is strictly true or false and never unknown because null comparisons are dropped inside the subquery",
            "not exists true or false mattum thaan return pannum, inner where null ah skip pannidum so poison aagathu",
        ],
        contradictions_train=[
            "because select 1 returns 1 instead of null so exists never sees null",
            "not exists treats null as equal to every emp_id",
            "not exists returns unknown when there is a null just like not in",
            "select 1 skips reading the manager_id column completely",
            "not exists fails and returns 0 rows when manager_id has null",
            # Tanglish
            "select 1 poduradhunala null varathu adhanala thaan work aagudhu",
            "not exists um not in madhiri null vandha unknown aagi 0 rows tharum",
        ],
        contradictions_val=[
            "not exists works only because select 1 avoids returning null",
            "not exists also turns into unknown when manager_id has null",
            "select 1 return panradhunala null skip aagudhu",
        ],
    ),
    # 8. GROUP BY collapses rows vs Window OVER preserves rows
    ConceptSpec(
        id="group_vs_window_grain",
        references=[
            "GROUP BY collapses or reduces rows into a single summary row per department, losing individual employee rows.",
            "A window function keeps all original employee rows intact and appends the department average alongside each row.",
            "GROUP BY changes the row grain to 1 row per group while OVER (PARTITION BY) preserves every original row.",
        ],
        positives_train=[
            "group by collapses 6 rows into 3 summary rows one per dept while over(partition by dept) keeps all 6 original rows and attaches the average to each",
            "group by reduces row count to one row per department and window function preserves every individual row and adds the dept_avg column",
            "group by merges rows into department buckets losing individual rows whereas window over keeps all rows intact",
            "group by rows collapse kar deta hai 1 row per dept me jabki window function saari 6 rows rakhta hai aur har row par dept avg laga deta hai",
            "window functions do not collapse rows they preserve original grain while group by collapses rows into 1 per group",
            "query a returns 3 collapsed rows while query b retains all 6 employee rows with their dept average alongside",
            "group by aggregates and reduces rows to 3 and over partition by preserves all 6 rows and stamps the aggregate on each",
            "group by changes grain to one row per dept whereas window function preserves every row",
            "group by squashes rows into 1 summary per department while window over keeps all 6 employee rows untouched",
            # Tanglish
            "group by rows ah collapse panni 1 row per dept aakum, ana window function ella 6 rows um preserve panni dept avg attach pannum",
            "group by 6 rows ah 3 rows ah kammiaakum, over(partition by dept) ella employee rows um appadiye vachukum",
            "group by rows ah merge pannidum, window function original rows ah collapse pannaama ovvoru row koodayum average kaatum",
        ],
        positives_val=[
            "group by collapses rows into one summary row per department while window over(partition by) preserves all original rows",
            "group by rows kam karke 3 bana deta hai par window function sab 6 employee rows preserve karta hai",
            "group by reduces rows to one per group whereas window functions keep every original row intact",
            "group by rows ah collapse panni 3 rows aakum, ana window function ella 6 rows um vachukum",
        ],
        contradictions_train=[
            "window functions collapse rows into one row per partition just like group by",
            "window functions only sort rows and cannot compute averages",
            "group by preserves all 6 individual employee rows",
            "group by and window functions cannot be used in the same query",
            "over(partition by dept) returns 3 rows just like group by",
            "window functions reduce 6 rows into 3 rows",
            # Tanglish
            "window function um group by madhiri rows ah 3 ah collapse pannidum",
            "group by ella 6 rows um preserve pannum, window function collapse pannum",
            "window function sort panna mattum thaan use aagum",
        ],
        contradictions_val=[
            "over(partition by) collapses the table to 3 rows just like group by",
            "group by keeps all 6 rows while window functions collapse them",
            "window function rows ah collapse panni 3 rows thaan tharum",
        ],
    ),
    # 9. Index Sargability (B-Tree scan vs Full Table Scan)
    ConceptSpec(
        id="index_sargable",
        references=[
            "Wrapping an indexed column in a function like STRFTIME or YEAR breaks sargability because the B-Tree stores raw order_date values, forcing a full table scan.",
            "Keeping order_date bare on one side with a range predicate allows the optimizer to traverse the sorted B-Tree directly.",
            "Applying functions or arithmetic to an indexed column disables B-Tree seeks and causes a full table scan.",
        ],
        positives_train=[
            "wrapping order_date in a function like year or strftime prevents the b-tree index from being used forcing a full table scan",
            "the b-tree stores raw order_date values in sorted order so applying a function breaks sargability and causes a full table scan",
            "because the column is wrapped in a function or math expression sql cannot seek into the b-tree index and must scan every row",
            "indexed column par function lagane se b-tree index use nahi ho paata aur full table scan hota hai bare column par range filter lagao",
            "non-sargable predicate hides the raw indexed value from the b-tree so the optimizer does a full scan instead of an index range scan",
            "keep the indexed column bare on one side like order_date >= 2026-02-01 so the b-tree index can be searched directly",
            "applying functions on indexed columns disables index lookup and forces scanning all rows",
            "rewriting as a range predicate on the bare column restores sargability and lets sql traverse the b-tree in log n",
            "b-tree indexes store raw sorted values not strftime outputs so calling strftime forces a full table scan while a bare date range uses an index seek",
            # Tanglish
            "indexed column mela function potta b-tree index use panna mudiyathu so full table scan aagum, bare column la range potta index use aagum",
            "b-tree la raw order_date thaan sorted ah irukum, strftime potta sargability break aagi ella rows um scan pannum",
            "column ah function kulla wrap panna full table scan nadakkum, range query potta b-tree index seek nadakkum",
        ],
        positives_val=[
            "applying a function to an indexed column breaks sargability and forces a full table scan instead of using the b-tree index",
            "column par function lagane se index bypass ho jaata hai aur full table scan karna padta hai",
            "keeping the indexed column bare lets the database seek directly down the sorted b-tree",
            "indexed column la function potta b-tree bypass aagi full table scan aagum, bare range potta index work aagum",
        ],
        contradictions_train=[
            "wrapping the indexed column in year() or strftime() still uses the b-tree index directly",
            "full table scan is faster than a b-tree index seek on large tables",
            "functions on indexed columns make the b-tree lookup faster",
            "adding + 100 to an indexed column does not affect index usage",
            "strftime still traverses the b-tree index normally",
            # Tanglish
            "strftime pottaalum b-tree index normal ah use aagum",
            "indexed column kooda + 100 add panna index affect aagathu",
            "full table scan index seek ah vida fast ah irukum",
        ],
        contradictions_val=[
            "year(order_date) still traverses the b-tree index normally",
            "putting arithmetic on an indexed column keeps the query sargable",
            "strftime use pannaalum b-tree index direct ah work aagum",
        ],
    ),
]


PREFIXES = [
    "",
    "because ",
    "in sql ",
    "basically ",
    "i think ",
    "simply put ",
]

TYPO_SWAPS = [
    ("because ", "bcz "),
    ("evaluates to ", "gives "),
    ("therefore ", "so "),
    ("whereas ", "while "),
    ("eliminates ", "drops "),
    ("preserves ", "keeps "),
    ("discards ", "removes "),
    ("returns ", "gives "),
    ("apram ", "appuram "),
    ("aagum", "agum"),
    ("pannum", "panum"),
]


def augment_student(text: str, rng: random.Random) -> str:
    t = text.lower().strip()
    if rng.random() < 0.35:
        p = rng.choice(PREFIXES)
        if p and not t.startswith(p):
            t = p + t
    if rng.random() < 0.5:
        a, b = rng.choice(TYPO_SWAPS)
        t = t.replace(a, b, 1)
    words = t.split()
    if len(words) > 7 and rng.random() < 0.28:
        idx = rng.randrange(len(words))
        w = words[idx]
        if len(w) > 5 and w.isalpha():
            pos = rng.randrange(1, len(w) - 1)
            words[idx] = w[:pos] + w[pos + 1 :]
    return " ".join(words)


INDIC_MARKERS = (
    # Hinglish
    "hai", "hota", "karta", "baad", "pehle", "kyunki", "isliye", "jaata",
    # Tanglish
    "apram", "appuram", "piragu", "munnadi", "aagum", "agum", "pannum", "pannidum",
    "varum", "varathu", "poyidum", "vachukum", "iruku", "irundha", "illa", "ella",
    "mattum", "thaan", "theriyala", "theriyathu", "kammiaakum", "mudiyathu",
)


def is_code_mixed(text: str) -> bool:
    tokens = set(text.lower().split())
    return any(m in tokens for m in INDIC_MARKERS)


def build_datasets(seed: int = 42) -> Tuple[List[dict], List[dict]]:
    rng = random.Random(seed)
    train_rows: List[dict] = []
    val_rows: List[dict] = []

    SIBLING_GROUPS = [
        {"left_join_null_pad", "where_after_left_join"},
        {"null_unknown", "not_in_null_poison"},
    ]

    def are_siblings(a: str, b: str) -> bool:
        return any(a in g and b in g for g in SIBLING_GROUPS)

    for c in CONCEPTS:
        other_concepts = [
            oc for oc in CONCEPTS if oc.id != c.id and not are_siblings(c.id, oc.id)
        ]

        for ref in c.references:
            # 1. Positives (upsample Hinglish + Tanglish so English & code-mixed are equally sharp)
            for p in c.positives_train:
                reps = 5 if is_code_mixed(p) else 3
                train_rows.append(
                    {
                        "concept_id": c.id,
                        "reference": ref,
                        "student": p,
                        "entailment": 1.0,
                        "contradiction": 0.0,
                        "specificity": 1.0,
                        "bucket": "positive",
                    }
                )
                for _ in range(reps):
                    train_rows.append(
                        {
                            "concept_id": c.id,
                            "reference": ref,
                            "student": augment_student(p, rng),
                            "entailment": 1.0,
                            "contradiction": 0.0,
                            "specificity": 1.0,
                            "bucket": "positive_aug",
                        }
                    )

            for p in c.positives_val:
                val_rows.append(
                    {
                        "concept_id": c.id,
                        "reference": ref,
                        "student": p,
                        "entailment": 1.0,
                        "contradiction": 0.0,
                        "specificity": 1.0,
                        "bucket": "positive",
                    }
                )

            # 2. Hard directional contradictions (upsample code-mixed contradictions like munnadi!)
            for neg in c.contradictions_train:
                reps = 5 if is_code_mixed(neg) else 4
                for k in range(reps):
                    txt = neg if k == 0 else augment_student(neg, rng)
                    train_rows.append(
                        {
                            "concept_id": c.id,
                            "reference": ref,
                            "student": txt,
                            "entailment": 0.0,
                            "contradiction": 1.0,
                            "specificity": 1.0,
                            "bucket": "contradiction",
                        }
                    )
            for neg in c.contradictions_val:
                val_rows.append(
                    {
                        "concept_id": c.id,
                        "reference": ref,
                        "student": neg,
                        "entailment": 0.0,
                        "contradiction": 1.0,
                        "specificity": 1.0,
                        "bucket": "contradiction",
                    }
                )

            # 3. Cross-concept hard negatives
            for oc in other_concepts:
                for sp in rng.sample(oc.positives_train, k=min(2, len(oc.positives_train))):
                    train_rows.append(
                        {
                            "concept_id": c.id,
                            "reference": ref,
                            "student": sp,
                            "entailment": 0.0,
                            "contradiction": 0.0,
                            "specificity": 1.0,
                            "bucket": "cross_negative",
                        }
                    )
                for sv in rng.sample(oc.positives_val, k=1):
                    val_rows.append(
                        {
                            "concept_id": c.id,
                            "reference": ref,
                            "student": sv,
                            "entailment": 0.0,
                            "contradiction": 0.0,
                            "specificity": 1.0,
                            "bucket": "cross_negative",
                        }
                    )

            # 4. Vague bluffs (include both English, Hinglish, and Tanglish bluffs every reference)
            for vb in rng.sample(VAGUE_BLUFFS_TRAIN, k=14):
                train_rows.append(
                    {
                        "concept_id": c.id,
                        "reference": ref,
                        "student": vb,
                        "entailment": 0.0,
                        "contradiction": 0.0,
                        "specificity": 0.0,
                        "bucket": "vague",
                    }
                )
            for vb in VAGUE_BLUFFS_VAL[:5]:
                val_rows.append(
                    {
                        "concept_id": c.id,
                        "reference": ref,
                        "student": vb,
                        "entailment": 0.0,
                        "contradiction": 0.0,
                        "specificity": 0.0,
                        "bucket": "vague",
                    }
                )

    rng.shuffle(train_rows)
    rng.shuffle(val_rows)
    return train_rows, val_rows


if __name__ == "__main__":
    out_dir = Path(__file__).parent / "data"
    out_dir.mkdir(parents=True, exist_ok=True)
    train_data, val_data = build_datasets()
    (out_dir / "train.json").write_text(json.dumps(train_data, indent=2))
    (out_dir / "val.json").write_text(json.dumps(val_data, indent=2))
    print(f"Generated {len(train_data)} train pairs and {len(val_data)} held-out val pairs.")
