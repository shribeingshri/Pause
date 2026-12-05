# PAUSE Evaluation Report

Generated at: `2026-12-05T06:24:56.383475+00:00` (offline mode: Rules + ML, `use_llm=False`).

`not_sure` verdicts are tracked separately rather than forced into scam/legit binary counts.

## handwritten_cases.csv

| Engine | Decided / Total | Not Sure | Accuracy | Precision | Scam Recall | F1 | Legit FPR | TN / FP / FN / TP |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| `rules_only` | 42/42 | 0 | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 0.0000 | 19 / 0 / 0 / 23 |
| `ml_only` | 42/42 | 0 | 0.9286 | 0.9545 | 0.9130 | 0.9333 | 0.0526 | 18 / 1 / 2 / 21 |
| `hybrid` | 41/42 | 1 | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 0.0000 | 18 / 0 / 0 / 23 |

### Hybrid Missed Scams (`handwritten_cases.csv`)
- None

### Hybrid False Alarms (`handwritten_cases.csv`)
- None

## eval_set.csv

| Engine | Decided / Total | Not Sure | Accuracy | Precision | Scam Recall | F1 | Legit FPR | TN / FP / FN / TP |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| `rules_only` | 3243/3243 | 0 | 0.8353 | 0.9851 | 0.5574 | 0.7120 | 0.0049 | 2049 / 10 / 524 / 660 |
| `ml_only` | 3243/3243 | 0 | 0.9944 | 0.9949 | 0.9899 | 0.9924 | 0.0029 | 2053 / 6 / 12 / 1172 |
| `hybrid` | 3181/3243 | 62 | 0.9934 | 0.9911 | 0.9902 | 0.9907 | 0.0049 | 2044 / 10 / 11 / 1116 |

### Hybrid Missed Scams (`eval_set.csv`)
- `eval_533` (general_scam_spam, pred=looks_ok): Would you like to see my XXX pics they are so hot they were nearly banned in the uk!
- `eval_579` (general_scam_spam, pred=looks_ok): TBS/PERSOLVO. been chasing us since Sept for£38 definitely not paying now thanks to your information. We will ignore them. Kath. Manchester.
- `eval_754` (general_scam_spam, pred=looks_ok): Babe: U want me dont u baby! Im nasty and have a thing 4 filthyguys. Fancy a rude time with a sexy bitch. How about we go slo n hard! Txt XX
- `eval_1546` (general_scam_spam, pred=looks_ok): Did you hear about the new "Divorce Barbie"? It comes with all of Ken's stuff!
- `eval_1598` (general_scam_spam, pred=looks_ok): You won't believe it but it's true. It's Incredible Txts! Reply G now to learn truly amazing things that will blow your mind. From O2FWD onl
- `eval_1869` (general_scam_spam, pred=looks_ok): Sorry I missed your call let's talk when you have the time. I'm on 07090201529
- `eval_1875` (general_scam_spam, pred=looks_ok): Xmas & New Years Eve tickets are now on sale from the club, during the day from 10am till 8pm, and on Thurs, Fri & Sat night this week. They
- `eval_2143` (general_scam_spam, pred=looks_ok): thesmszone.com lets you send free anonymous and masked messages..im sending this message from there..do you see the potential for abuse???
- `eval_2654` (general_scam_spam, pred=looks_ok): SMS. ac JSco: Energy is high, but u may not know where 2channel it. 2day ur leadership skills r strong. Psychic? Reply ANS w/question. End? 
- `eval_2933` (general_scam_spam, pred=looks_ok): FreeMsg Hey there darling it's been 3 week's now and no word back! I'd like some fun you up for it still? Tb ok! XxX std chgs to send, £1.50
- `eval_3040` (financial_investment, pred=looks_ok): Reliance Jio Anniversary: Congratulations! Your SIM was selected for a prize of an iPhone 15 Pro. Pay Rs 1,500 as shipping charges to receiv

### Hybrid False Alarms (`eval_set.csv`)
- `eval_1821` (legit, pred=be_careful): Kotak Bank: OTP for your UPI registration is 614387. Valid for 5 minutes. Do not share with anyone. If not requested by you, your number is 
- `eval_1836` (legit, pred=be_careful): BSES: Your electricity bill for October is INR 2193. Due date: 2025-09-18. Pay online: https://bsesdelhi.com
- `eval_1867` (legit, pred=be_careful): MSEDCL: Bill amount INR June for 4192. Pay at https://mahadiscom.in by 2025-09-08
- `eval_2478` (legit, pred=be_careful): Your OTP for Kotak Bank card transaction is 703294. Valid for 5 minutes. Do not share with anyone. Beware of fraudsters.
- `eval_2491` (legit, pred=likely_scam): nterested to keep your Nokia secure from theft? You can with F-Secure Mobile Security. Download free trial: http://store.ovi.com/publisher/F
- `eval_2743` (legit, pred=be_careful): Your OTP for SBI card transaction is 184567. Valid for 5 minutes. Do not share with anyone. Beware of fraudsters.
- `eval_2817` (legit, pred=be_careful): BSES: Your electricity bill for May is INR 4080. Due date: 2025-09-23. Pay online: https://bsesdelhi.com
- `eval_2874` (legit, pred=be_careful): Canara Bank: OTP for your UPI registration is 932821. Valid for 5 minutes. Do not share with anyone. If not requested by you, your number is
- `eval_2944` (legit, pred=be_careful): IndusInd Bank: OTP for your UPI registration is 120706. Valid for 5 minutes. Do not share with anyone. If not requested by you, your number 
- `eval_2967` (legit, pred=be_careful): Your OTP for Yes Bank card transaction is 587859. Valid for 5 minutes. Do not share with anyone. Beware of fraudsters.
