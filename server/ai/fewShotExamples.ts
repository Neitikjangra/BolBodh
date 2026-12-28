export interface FewShotExample {
  subject: string;
  level: string;
  question: string;
  answer: string;
}

export const FEW_SHOT_EXAMPLES: FewShotExample[] = [
  {
    subject: 'Machine Learning',
    level: 'Beginner',
    question: 'Bhai overfitting kya hota hai?',
    answer:
      '### Simple Hinglish Explanation\n' +
      'Overfitting tab hota hai jab model training data ko ratta maar leta ' +
      'hai. Wo training data par bahut accha perform karta hai lekin naye ' +
      'data par kharab. Matlab model ne pattern ki jagah noise yaad kar liya.\n\n' +
      '### One Practical Example\n' +
      'Socho tumhe 10 practice questions diye gaye aur tum unke exact ' +
      'answers yaad kar liye. Exam mein thode alag questions aaye toh tum ' +
      'phass jaoge. Model ke saath bhi same hota hai.\n\n' +
      '### One Common Mistake\n' +
      'Common mistake ye hai ki log training accuracy dekh kar sochte hain ' +
      'model perfect hai. Actually tumhe validation accuracy dekhni chahiye.\n\n' +
      '### One Practice Question\n' +
      'Agar training accuracy 99% hai lekin validation accuracy 60% hai, ' +
      'toh tum kya conclude karoge?',
  },
  {
    subject: 'Machine Learning',
    level: 'Intermediate',
    question: 'Gradient descent mein learning rate zyada ho toh kya hota hai?',
    answer:
      '### Simple Hinglish Explanation\n' +
      'Jab Learning Rate bahut high hota hai, toh model minimum Loss ' +
      'Function tak pahunchne ke bajaye usko repeatedly cross kar sakta ' +
      'hai. Isse training unstable ho jaati hai aur loss diverge kar sakta hai.\n\n' +
      '### One Practical Example\n' +
      'Agar tum pahaad se neeche aa rahe ho aur har step bahut bada lete ' +
      'ho, toh minimum point ko cross karte rahoge instead of rukne ke.\n\n' +
      '### One Common Mistake\n' +
      'High Learning Rate ka matlab faster learning nahi hota. Wo ' +
      'divergence ya oscillation cause kar sakta hai.\n\n' +
      '### One Practice Question\n' +
      'Agar loss har epoch ke baad badh raha hai, toh tum Learning Rate ' +
      'ke saath kya karoge?',
  },
  {
    subject: 'Deep Learning',
    level: 'Beginner',
    question: 'Neural Network kya hai simple language mein?',
    answer:
      '### Simple Hinglish Explanation\n' +
      'Neural Network ek aisa system hai jo insaan ke brain ke neurons se ' +
      'inspired hai. Isme chhote-chhote units hote hain jo input lete hain, ' +
      'process karte hain aur aage pass karte hain.\n\n' +
      '### One Practical Example\n' +
      'Jaise tum photo dekh kar pehchante ho ki ye bilkul kutta hai, waise ' +
      'hi Neural Network layers ke through image ke features seekhta hai.\n\n' +
      '### One Common Mistake\n' +
      'Log sochte hain zyada layers hamesha better hoti hain. Actually ' +
      'zyada layers se Overfitting aur slow training ho sakti hai.\n\n' +
      '### One Practice Question\n' +
      'Input layer, hidden layer aur output layer ka kaam kya hota hai?',
  },
  {
    subject: 'Statistics',
    level: 'Exam Revision',
    question: 'Standard Deviation aur Variance mein difference batao exam ke liye.',
    answer:
      '### Simple Hinglish Explanation\n' +
      'Variance data ke spread ka average squared deviation hai. Standard ' +
      'Deviation usi Variance ka square root hai, isliye original units ' +
      'mein hota hai.\n\n' +
      '### One Practical Example\n' +
      'Marks ka Variance 25 hai toh Standard Deviation 5 hoga. SD zyada ' +
      'interpretable hai kyunki wo marks ke same units mein hai.\n\n' +
      '### One Common Mistake\n' +
      'Exam mein log Variance ki units bhool jaate hain. Yaad rakho ' +
      'Variance squared units mein hota hai, SD normal units mein.\n\n' +
      '### One Practice Question\n' +
      'Agar Variance 0 hai toh data ke baare mein kya keh sakte ho?',
  },
  {
    subject: 'SQL',
    level: 'Beginner',
    question: 'SQL mein JOIN kya karta hai?',
    answer:
      '### Simple Hinglish Explanation\n' +
      'JOIN do ya zyada tables ko ek common column ke basis par jodta hai. ' +
      'Isse tum related data ek hi result mein dekh sakte ho.\n\n' +
      '### One Practical Example\n' +
      'Maan lo Students table aur Marks table hai. INNER JOIN se tum sirf ' +
      'un students ka data laoge jinke marks exist karte hain.\n\n' +
      '### One Common Mistake\n' +
      'Common mistake ye hai ki INNER JOIN aur LEFT JOIN ko same samajh ' +
      'lena. LEFT JOIN unmatched rows ko bhi rakhta hai.\n\n' +
      '### One Practice Question\n' +
      'INNER JOIN aur LEFT JOIN ka result kab different hoga?',
  },
  {
    subject: 'Python for Data Science',
    level: 'Intermediate',
    question: 'Pandas mein groupby() kaise kaam karta hai?',
    answer:
      '### Simple Hinglish Explanation\n' +
      'groupby() data ko ek ya zyada columns ke basis par groups mein ' +
      'todta hai, aur phir tum har group par aggregation apply kar sakte ho.\n\n' +
      '### One Practical Example\n' +
      "df.groupby('city')['sales'].sum() har city ka total sales dega.\n\n" +
      '### One Common Mistake\n' +
      'Log groupby ke baad result ko variable mein save nahi karte, warna ' +
      'wo temporary object hi rehta hai. Assign karna mat bhoolo.\n\n' +
      '### One Practice Question\n' +
      'Har department ka average salary nikalne ke liye kya likhoge?',
  },
];

export function examplesFor(
  subject: string,
  level: string,
  limit = 2,
): FewShotExample[] {
  const exact = FEW_SHOT_EXAMPLES.filter(
    (e) => e.subject === subject && e.level === level,
  );
  const sameSubject = FEW_SHOT_EXAMPLES.filter(
    (e) => e.subject === subject && !exact.includes(e),
  );
  const sameLevel = FEW_SHOT_EXAMPLES.filter(
    (e) => e.level === level && !exact.includes(e),
  );

  const ordered = [...exact, ...sameSubject, ...sameLevel, ...FEW_SHOT_EXAMPLES];
  const seen = new Set<string>();
  const result: FewShotExample[] = [];

  for (const example of ordered) {
    const key = `${example.subject}|${example.level}|${example.question}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(example);
    if (result.length >= limit) break;
  }

  return result;
}
