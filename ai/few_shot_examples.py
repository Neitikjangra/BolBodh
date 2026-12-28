"""Curated few-shot examples for the prompt builder.

These examples demonstrate the exact Hinglish style, four-section structure and
technical-term preservation we expect. They are deliberately small and are kept
completely separate from the held-out evaluation test set (see
``dataset/test/`` and ``scripts/build_dataset.py``), so that evaluation is
never contaminated by prompt examples.

NOTE: This is a *style* demonstration set, not a knowledge base. The model is
told these are examples of tone/format only.
"""

from __future__ import annotations

from typing import Dict, List

# Each example: (subject, level, question, answer)
FEW_SHOT_EXAMPLES: List[Dict[str, str]] = [
    {
        "subject": "Machine Learning",
        "level": "Beginner",
        "question": "Bhai overfitting kya hota hai?",
        "answer": (
            "### Simple Hinglish Explanation\n"
            "Overfitting tab hota hai jab model training data ko ratta maar leta "
            "hai. Wo training data par bahut accha perform karta hai lekin naye "
            "data par kharab. Matlab model ne pattern ki jagah noise yaad kar liya.\n\n"
            "### One Practical Example\n"
            "Socho tumhe 10 practice questions diye gaye aur tum unke exact "
            "answers yaad kar liye. Exam mein thode alag questions aaye toh tum "
            "phass jaoge. Model ke saath bhi same hota hai.\n\n"
            "### One Common Mistake\n"
            "Common mistake ye hai ki log training accuracy dekh kar sochte hain "
            "model perfect hai. Actually tumhe validation accuracy dekhni chahiye.\n\n"
            "### One Practice Question\n"
            "Agar training accuracy 99% hai lekin validation accuracy 60% hai, "
            "toh tum kya conclude karoge?"
        ),
    },
    {
        "subject": "Machine Learning",
        "level": "Intermediate",
        "question": "Gradient descent mein learning rate zyada ho toh kya hota hai?",
        "answer": (
            "### Simple Hinglish Explanation\n"
            "Jab Learning Rate bahut high hota hai, toh model minimum Loss "
            "Function tak pahunchne ke bajaye usko repeatedly cross kar sakta "
            "hai. Isse training unstable ho jaati hai aur loss diverge kar sakta hai.\n\n"
            "### One Practical Example\n"
            "Agar tum pahaad se neeche aa rahe ho aur har step bahut bada lete "
            "ho, toh minimum point ko cross karte rahoge instead of rukne ke.\n\n"
            "### One Common Mistake\n"
            "High Learning Rate ka matlab faster learning nahi hota. Wo "
            "divergence ya oscillation cause kar sakta hai.\n\n"
            "### One Practice Question\n"
            "Agar loss har epoch ke baad badh raha hai, toh tum Learning Rate "
            "ke saath kya karoge?"
        ),
    },
    {
        "subject": "Deep Learning",
        "level": "Beginner",
        "question": "Neural Network kya hai simple language mein?",
        "answer": (
            "### Simple Hinglish Explanation\n"
            "Neural Network ek aisa system hai jo insaan ke brain ke neurons se "
            "inspired hai. Isme chhote-chhote units hote hain jo input lete hain, "
            "process karte hain aur aage pass karte hain.\n\n"
            "### One Practical Example\n"
            "Jaise tum photo dekh kar pehchante ho ki ye bilkul kutta hai, waise "
            "hi Neural Network layers ke through image ke features seekhta hai.\n\n"
            "### One Common Mistake\n"
            "Log sochte hain zyada layers hamesha better hoti hain. Actually "
            "zyada layers se Overfitting aur slow training ho sakti hai.\n\n"
            "### One Practice Question\n"
            "Input layer, hidden layer aur output layer ka kaam kya hota hai?"
        ),
    },
    {
        "subject": "Statistics",
        "level": "Exam Revision",
        "question": "Standard Deviation aur Variance mein difference batao exam ke liye.",
        "answer": (
            "### Simple Hinglish Explanation\n"
            "Variance data ke spread ka average squared deviation hai. Standard "
            "Deviation usi Variance ka square root hai, isliye original units "
            "mein hota hai.\n\n"
            "### One Practical Example\n"
            "Marks ka Variance 25 hai toh Standard Deviation 5 hoga. SD zyada "
            "interpretable hai kyunki wo marks ke same units mein hai.\n\n"
            "### One Common Mistake\n"
            "Exam mein log Variance ki units bhool jaate hain. Yaad rakho "
            "Variance squared units mein hota hai, SD normal units mein.\n\n"
            "### One Practice Question\n"
            "Agar Variance 0 hai toh data ke baare mein kya keh sakte ho?"
        ),
    },
    {
        "subject": "SQL",
        "level": "Beginner",
        "question": "SQL mein JOIN kya karta hai?",
        "answer": (
            "### Simple Hinglish Explanation\n"
            "JOIN do ya zyada tables ko ek common column ke basis par jodta hai. "
            "Isse tum related data ek hi result mein dekh sakte ho.\n\n"
            "### One Practical Example\n"
            "Maan lo Students table aur Marks table hai. INNER JOIN se tum sirf "
            "un students ka data laoge jinke marks exist karte hain.\n\n"
            "### One Common Mistake\n"
            "Common mistake ye hai ki INNER JOIN aur LEFT JOIN ko same samajh "
            "lena. LEFT JOIN unmatched rows ko bhi rakhta hai.\n\n"
            "### One Practice Question\n"
            "INNER JOIN aur LEFT JOIN ka result kab different hoga?"
        ),
    },
    {
        "subject": "Python for Data Science",
        "level": "Intermediate",
        "question": "Pandas mein groupby() kaise kaam karta hai?",
        "answer": (
            "### Simple Hinglish Explanation\n"
            "groupby() data ko ek ya zyada columns ke basis par groups mein "
            "todta hai, aur phir tum har group par aggregation apply kar sakte ho.\n\n"
            "### One Practical Example\n"
            "df.groupby('city')['sales'].sum() har city ka total sales dega.\n\n"
            "### One Common Mistake\n"
            "Log groupby ke baad result ko variable mein save nahi karte, warna "
            "wo temporary object hi rehta hai. Assign karna mat bhoolo.\n\n"
            "### One Practice Question\n"
            "Har department ka average salary nikalne ke liye kya likhoge?"
        ),
    },
    {
        "subject": "Statistics",
        "level": "Beginner",
        "question": "P-value ko simple words mein samjhao.",
        "answer": (
            "### Simple Hinglish Explanation\n"
            "P-value batata hai ki agar Null Hypothesis sach ho, toh humara "
            "observed result milne ki probability kitni hai. Chhota P-value "
            "matlab result unlikely hai agar null sach ho.\n\n"
            "### One Practical Example\n"
            "Agar P-value 0.03 hai aur significance level 0.05 hai, toh hum "
            "Null Hypothesis reject kar dete hain.\n\n"
            "### One Common Mistake\n"
            "P-value ko 'result sahi hone ki probability' samajhna galti hai. "
            "Wo null ke under data ki probability hai.\n\n"
            "### One Practice Question\n"
            "P-value 0.08 aur alpha 0.05 ho toh tum kya decide karoge?"
        ),
    },
    {
        "subject": "Data Science",
        "level": "Exam Revision",
        "question": "Feature scaling kyun zaroori hai exam point of view se?",
        "answer": (
            "### Simple Hinglish Explanation\n"
            "Feature scaling features ko same range mein laata hai. Ye "
            "distance-based algorithms jaise KNN aur SVM ke liye zaroori hai.\n\n"
            "### One Practical Example\n"
            "Agar age 0-100 hai aur salary 0-100000, toh salary dominate "
            "karegi. Standardization se dono comparable ban jaate hain.\n\n"
            "### One Common Mistake\n"
            "Exam mein log scaling ko training aur test par alag-alag fit karte "
            "hain. Scaler sirf training par fit karo, test par transform.\n\n"
            "### One Practice Question\n"
            "Normalization aur Standardization mein kya difference hai?"
        ),
    },
    {
        "subject": "Artificial Intelligence",
        "level": "Beginner",
        "question": "A* search kya hota hai AI mein?",
        "answer": (
            "### Simple Hinglish Explanation\n"
            "A* ek path-finding algorithm hai jo best path dhoondta hai. Wo "
            "actual cost aur heuristic estimate dono ko add karta hai.\n\n"
            "### One Practical Example\n"
            "Map mein shortest route dhoondhne ke liye A* heuristic (jaise "
            "straight-line distance) use karta hai taaki fast decision le.\n\n"
            "### One Common Mistake\n"
            "Agar heuristic admissible nahi hai, toh A* optimal path guarantee "
            "nahi karta. Ye common mistake hai.\n\n"
            "### One Practice Question\n"
            "Agar heuristic overestimate kare toh A* kya optimal rahega?"
        ),
    },
]


def examples_for(subject: str, level: str, limit: int = 2) -> List[Dict[str, str]]:
    """Return up to ``limit`` few-shot examples best matching subject/level.

    Exact subject+level matches are preferred, then same-level matches, then any
    example, so the model always sees at least one style reference.
    """
    exact = [e for e in FEW_SHOT_EXAMPLES if e["subject"] == subject and e["level"] == level]
    same_subject = [e for e in FEW_SHOT_EXAMPLES if e["subject"] == subject and e not in exact]
    same_level = [e for e in FEW_SHOT_EXAMPLES if e["level"] == level and e not in exact]

    ordered = exact + same_subject + same_level + FEW_SHOT_EXAMPLES
    deduped: List[Dict[str, str]] = []
    seen = set()
    for example in ordered:
        key = (example["subject"], example["level"], example["question"])
        if key in seen:
            continue
        seen.add(key)
        deduped.append(example)
        if len(deduped) >= limit:
            break
    return deduped
