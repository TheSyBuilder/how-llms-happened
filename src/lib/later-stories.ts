export const laterStories: Record<string, {headline:string; problem:string; idea:string[]; diagram:string[]; play:string; mattered:string; deeperTitle:string; deeper:string|string[]; sourceNote:string}> = {
  "chinchilla": {
    "headline": "Buy enough reading, too.",
    "problem": "A larger model has more adjustable numbers, called parameters. But those numbers still need examples to learn from. If you spend the whole budget making the model bigger, you may leave too little budget to teach it.",
    "idea": [
      "Hoffmann and colleagues studied how to divide training compute between parameters and tokens, the pieces of text a model reads. Their 2022 Chinchilla study found that model size and training tokens should grow roughly together as the compute budget grows. This replaced the 2020 rule from Kaplan and colleagues, which put most new compute into size. With four times the budget, Kaplan’s rule makes the model 2.8 times bigger and the text 1.5 times longer. Chinchilla’s doubles both.",
      "Think of a fixed rectangle: one side is model size, the other is reading. Stretch one side and the other must shrink. The best balance depends on how much each ingredient improves prediction."
    ],
    "diagram": [
      "More parameters",
      "Fixed compute",
      "More training tokens"
    ],
    "play": "Gopher overspent. Can you split it better?",
    "mattered": "The useful question became “How much training will this model get?” Smaller, well-trained models are also cheaper to run. LLaMA took that further in 2023: its 7-billion-parameter model read a trillion tokens, about seven times what this rule asks for, because a small model costs less every time someone uses it. That release is the open models chapter.",
    "deeperTitle": "Budget and loss",
    "deeper": "A common approximation is C ≈ 6ND, with N parameters and D training tokens. The paper fits loss as L = E + A/N^α + B/D^β. The game uses this formula with the coefficients Besiroglu and colleagues refitted in 2024 (E = 1.82, A = 482, B = 2085, α = 0.348, β = 0.366), which puts the best split near 20 tokens per parameter. A score of 53% means a perfect split of 53% of the compute would reach the same loss. The loss gap itself can be tiny: Gopher’s is 0.019. Chinchilla used 70 billion parameters and 1.4 trillion tokens and outperformed the 280-billion-parameter Gopher on the evaluations reported, at the same training compute budget. Why did the two papers disagree? Kaplan’s exponents are 0.73 for size and 0.27 for text; Hoffmann’s three methods gave 0.46 to 0.50 for size. Hoffmann and colleagues blamed Kaplan’s fixed token count and learning-rate schedule, and its small models. Later work points elsewhere. Pearce and Song (2024) trace most of the gap to counting parameters without the embedding tables, at small scale. Porian and colleagues (2024) reproduced Kaplan’s result, then recovered Chinchilla’s by counting the last layer’s compute, shortening the warm-up and tuning the optimiser for each size. They found the learning-rate schedule was not essential. Both support Chinchilla’s rule. Training-optimal allocation does not automatically minimize the cost of serving many future answers.",
    "sourceNote": "Abstract, Section 2 and Table 2: the comparison with Kaplan et al. Sections 3–4: compute allocation, fitted loss, Chinchilla training and comparison with Gopher. Appendix D.4: the 2.80- and 4.74-billion-parameter models trained on the same 10²¹ FLOPs. Also Kaplan et al., Table 6 (arXiv 2001.08361); Besiroglu et al. (arXiv 2404.10102); Pearce & Song (arXiv 2406.12907); Porian et al. (arXiv 2406.19146)."
  },
  "open-models": {
    "headline": "Get the weights. Make it yours.",
    "problem": "Using a model through a website is one thing. Running it yourself is another. For that, you need its weights—the numbers it learned during training. Making your own from scratch can cost a lot.",
    "idea": [
      "Releasing model weights lets other researchers run, study and adapt an existing model. LLaMA (2023) presented models from 7 to 65 billion parameters trained using publicly available datasets. Its 13-billion model beat the 175-billion GPT-3 on most of the tests reported, and it could run on a single graphics card.",
      "Access comes in degrees. A weights release, a dataset release and permission for a particular use are separate questions. OPT and BLOOM belong in this story too; “open” does not mean every release has identical terms."
    ],
    "diagram": [
      "Shared weights",
      "Your hardware",
      "Study and adapt"
    ],
    "play": "How small can it go?",
    "mattered": "A downloadable model makes experimentation less dependent on an API. Memory remains a practical constraint, and squeezing the numbers is how most people get around it. It is not free: what breaks first depends on what you ask. Next, GPT-4 shows a model reading pictures as well as text.",
    "deeperTitle": "Weights are only the start",
    "deeper": "Weight storage in bytes is N × b / 8, where b is bits per weight. Quantization stores numbers at lower precision. The first part of the game rounds 250,300 GloVe word-vector numbers into 16, 4 or 2 equal steps between −64 and 64; about 1% lie outside and move to the end step. It then re-marks three tests, and a version passes with 85% of the 8-bit version’s right answers, a mark we chose. The second part counts weights only, in decimal GB, and keeps a quarter of memory (at least 2 GB) for the system, activations and the KV cache. The Llama 3 8B figures are for plain rounding in blocks of 128 weights (Huang et al., 2024, Table 3). Better methods hold up a little longer. LLaMA reports that its 13B model outperformed GPT-3 on most of its benchmarks. That is an evaluation-specific result, not a claim that every smaller model is better. The original release was aimed at researchers; inspect each release’s actual license before assuming reuse rights. LoRA (2021) offers a way to adapt a model without training all its weights: keep the original weights fixed and learn a small update represented by two narrow matrices. This reduces trainable parameters; the original weights still need to be stored. The game does not simulate LoRA training.",
    "sourceNote": "Abstract and model section: size range, training data and benchmark comparison. OPT and BLOOM papers explain their respective release motivations and access approaches. Huang et al., An Empirical Study of LLaMA3 Quantization (arXiv 2404.14047), Table 3: accuracy at 16, 4 and 2 bits. Hu et al., LoRA, Abstract and Section 4: freezing pretrained weights and training low-rank matrix updates."
  },
  "mixture-of-experts": {
    "headline": "A bigger team. A smaller shift.",
    "problem": "Must every part of a model work on every piece of text? What if it could send each piece to just one of several helpers?",
    "idea": [
      "A mixture of experts replaces some network blocks with several alternatives. A router chooses which expert, a small neural network, will process each token. Switch Transformers (2021) simplified this to one selected expert per token.",
      "The idea is older than Switch: Jacobs, Jordan, Nowlan and Hinton trained a gate to pick among expert networks in 1991, and Shazeer and colleagues put thousands of sparsely gated experts into a language model in 2017. Recent open models such as Mixtral (2024) still use it, sending each token to two of eight experts.",
      "These experts learn; they are not manually assigned subjects such as history or math. What they end up good at is hard to name. The router reads what the model has worked out about that token so far, never how busy an expert is. If too many tokens pick the same expert, the extra ones skip it. So balance has to be learned in training, by adding a penalty for uneven work."
    ],
    "diagram": [
      "Token",
      "Router chooses",
      "One expert runs"
    ],
    "play": "Make them share.",
    "mattered": "Sparse activation separates total capacity from work per token. It still has storage and communication costs. The design is still in use: DeepSeek-V4-Flash, released in 2026, stores 284 billion parameters and uses 13 billion for each token. Next, a model learns from pictures paired with captions.",
    "deeperTitle": "Routing and capacity",
    "deeper": "Switch chooses the expert with the largest router probability and scales its output by that probability. Its balancing loss is α · N · Σ fᵢPᵢ: N experts, fᵢ the share of tokens sent to expert i, Pᵢ the share of router probability it receives. Each expert’s capacity is tokens ÷ experts × a capacity factor; overflowing tokens skip the expert through a residual connection. The game trains that layer on letters: 8 experts, 7,795 numbers in all, 1,000 steps of 96 letters, the paper’s balancing loss, and a capacity factor of 1.25 when it is marked. During practice it sets no limit, and its router takes plain gradient steps, which makes the pile-up quick to see. Its best α is not a guide for real models: Switch used 0.01. The paper reports up to 7× pretraining speed gains in its T5-based comparisons; this is not a universal inference speedup. On naming experts: Mixtral’s authors saw no obvious pattern by topic and some by syntax. ST-MoE (2022) found some encoder experts that favoured punctuation, verbs or numbers, and no meaningful specialisation in its decoder. All expert weights still need storage.",
    "sourceNote": "Sections 2–3: top-one routing, expert capacity, balancing and stability; abstract and experiments: the qualified pretraining speed comparison. Jiang et al., Mixtral, Section 5: routing analysis. Zoph et al., ST-MoE (arXiv 2202.08906), Section 7: what experts specialise in. DeepSeek-V4-Flash model card: parameter counts."
  },
  "clip": {
    "headline": "Let the caption be the label.",
    "problem": "An image classifier learned a fixed list of names. The original ResNet-50 trained on 1.28 million pictures that people had sorted into ImageNet’s categories. To recognise anything off the list, someone had to collect and label more pictures.",
    "idea": [
      "The web was already full of pictures with words next to them. Radford and colleagues gathered 400 million image and text pairs and trained two networks together. One turns a picture into a list of numbers. The other does the same for a caption. The lesson is always the same: pull each picture toward its own caption and push it away from the other captions in the batch.",
      "Naming a picture then becomes a comparison. Write one caption for each possible answer and take the closest. The best CLIP model named 76.2% of ImageNet pictures correctly this way. That matches the original ResNet-50, and CLIP had used none of its 1.28 million labelled examples.",
      "How you word the caption matters, because web captions are rarely a single word. Writing “A photo of a {label}.” instead of the bare label raised ImageNet accuracy by 1.3%. Averaging 80 different wordings added another 3.5%."
    ],
    "diagram": [
      "Two encoders",
      "One shared space",
      "Name by nearest caption"
    ],
    "play": "Teach pictures to meet words.",
    "mattered": "The list of labels became something you can type. The limits are just as clear. The authors found CLIP poor at counting objects and at telling apart car models, flower species and aircraft types. On handwritten digits it got 88%, worse than a simple classifier working on raw pixels. In March 2021 Goh and colleagues showed that writing can override the picture: they put a paper label saying “iPod” on an apple, and the model’s confidence in “iPod” was 99.7%. CLIP also learned from unfiltered web text and took on its prejudice. When the authors offered it crime-related labels for photos of faces, it gave them to 16.5% of the men and 9.8% of the women. Next, people compare a model’s answers and teach it which ones they prefer.",
    "deeperTitle": "The loss, and what “zero-shot” hides",
    "deeper": "A batch of N pairs fills an N × N table with sᵢⱼ = (uᵢ · vⱼ) / τ, where u and v are the picture and caption vectors scaled to length 1 and τ is a learned temperature. The loss is the average of −log softmax(sᵢᵢ) taken along each row and down each column, so every picture must find its caption and every caption its picture. CLIP used N = 32,768. The game uses the same loss with N = 12, the paper’s starting temperature of 0.07 and the Adam optimizer. Its picture encoder has 16 learned 5 × 5 filters and one hidden layer. Its caption encoder adds up one learned vector per word, like the bag-of-words baseline in the paper’s Figure 2, where CLIP itself settled on a Transformer. The map flattens 16 numbers to the two directions with the most spread, so some distances are lost. “Zero-shot” also needs care. The authors say they repeatedly checked full validation sets while developing CLIP, which a true zero-shot test would not allow, and that their main collection of 27 datasets was shaped alongside the model.",
    "sourceNote": "Radford et al., Sections 2.2–2.5 and Figures 2–3: dataset, loss, batch size and encoders. Sections 3.1.3–3.1.4: the ImageNet result and caption wording. Section 6: counting, fine-grained classes, digits and the validation-set caveat. Section 7.1: the FairFace test. Goh et al., “Typographic Attacks”: the labelled apple. The GPT-4 report does not say how its picture input works, so this chapter makes no link from CLIP to its design."
  },
  "tools-and-agents": {
    "headline": "An answer can take a detour.",
    "problem": "A model asked to total a restaurant bill needs the prices, the sums and today’s exchange rate. Fluent text does not supply any of them reliably. A menu search and a calculator can. The model still has to decide which one to use, and when.",
    "idea": [
      "In 2022 Shunyu Yao and colleagues had a model write three kinds of line in turn. A thought says what is known and what is still missing. An action calls a tool. An observation is what the tool sends back. They called it ReAct, for reasoning and acting.",
      "The thoughts change nothing outside the model, and they still matter. The authors ran the same model with the thoughts removed, a version they called Act. It broke goals into the wrong pieces and lost track of what it had already done. In the game you supply the thoughts for one agent while another runs without them."
    ],
    "diagram": [
      "Think",
      "Act, then read the result",
      "Think again"
    ],
    "play": "Do the agent’s thinking.",
    "mattered": "On household tasks in a text world, the best run with thoughts finished 71% and the best run without them 45%. The model was not retrained. A few written examples in the prompt were enough. In 2023 Toolformer took the other road and trained a model to place tool calls itself. Next, a language model reaches the public as a conversation.",
    "deeperTitle": "The loop and its limits",
    "deeper": "Acting did not win everywhere. On HotpotQA, questions that need facts from several pages, writing out reasoning with no tools scored 29.4% and ReAct 27.4%, with Act last at 25.7%. In a sample of ReAct’s failures, 23% came from searches that returned nothing useful. On WebShop, a mock store with real products, ReAct finished 40.0% of requests, Act 30.1% and human experts 59.6%. Toolformer has a model propose tool calls in ordinary text and keeps the ones that make the next words easier to predict. In the game, the tools are small functions in your browser. They contact no services. You choose from thoughts we wrote, and we wrote the other run in full.",
    "sourceNote": "ReAct Section 2: thoughts, actions and observations. Table 1: HotpotQA. Table 2: failure types. Tables 3 and 4: household tasks and WebShop. Toolformer abstract and method: API-call generation and filtering."
  },
  "dpo": {
    "headline": "Teach the comparison directly.",
    "problem": "Suppose people choose the clearer of two answers. Can the model learn straight from that choice, with fewer steps in between?",
    "idea": [
      "Direct Preference Optimization (DPO, 2023) trains on a fixed set of pairs, each with a preferred and a rejected answer. It compares how much the model favors each answer relative to a frozen copy of where it started, then adjusts the model using a single training objective. Nobody has to train a separate judge, and the model does not have to write new answers while it learns.",
      "The objective rewards a wider gap between the two answers. It does not ask for the preferred answer to become common. In practice its probability often drops during training, and what grows can be an answer that was in no pair. The frozen copy limits this by holding the model near where it began. A preference says which answer people chose; it is not proof that the answer is true."
    ],
    "diagram": [
      "Chosen + rejected",
      "Widen the gap",
      "Hold to a frozen copy"
    ],
    "play": "Label, seal, train.",
    "mattered": "DPO simplifies the training procedure by removing the separately fitted reward model and the reinforcement-learning sampling loop during this training stage. It still only teaches a model which answer people liked. Reasoning models, which arrive in 2024, are rewarded for reaching an answer that can be checked.",
    "deeperTitle": "A pairwise objective",
    "deeper": "For prompt x and answers w (preferred) and l (rejected), let Δ = log[π(w|x)/πref(w|x)] − log[π(l|x)/πref(l|x)]. DPO minimizes −log σ(βΔ), where σ is the logistic function. The game minimizes this loss over 30 labels for a softmax over five answer styles with one trainable number t: π(y) ∝ πref(y) · exp(t · style(y)). Nine of ten raters agree with you, so with consistent picks the loss is lowest at Δ = log(9)/β. That is why a small β lets the model run far from the frozen copy. The game’s steps start small and grow, and are divided by β², so that every setting settles in 30 steps. Because all five styles share one number, moving away from the rejected style also moves the model toward styles nobody compared. Razin and colleagues (2024) call the drop in the preferred answer’s probability likelihood displacement. In one of their tests, training Llama-3-8B-Instruct to prefer refusals cut its refusal rate from 74.4% to 33.4%. The DPO paper reports competitive or better results than PPO on its preference tasks, with β between 0.05 and 5 in its sentiment experiment.",
    "sourceNote": "Sections 3–4 and Equation 7: reference-relative preference objective, trained on an offline dataset. Section 6 and Figure 2: comparisons with PPO and the range of β. Razin et al., Abstract: likelihood displacement and the refusal result."
  },
  "chain-of-thought": {
    "headline": "Leave room for the middle.",
    "problem": "An answer-only example hides how the answer was reached. For a question with several operations, the reader may need to keep track of an intermediate quantity.",
    "idea": [
      "Chain-of-thought prompting supplies examples with intermediate reasoning steps before the final answer. Wei and colleagues showed in 2022 that this could improve arithmetic, commonsense and symbolic reasoning in sufficiently large language models. Their largest model, PaLM 540B, went from solving 17.9% of a set of school math problems to 56.9%.",
      "The prompt supplies a pattern for working through a problem; it does not update the model’s weights. Size mattered. On the same problems every model they tested under 10 billion parameters did worse with steps than without. Its steps were fluent, but they did not follow."
    ],
    "diagram": [
      "Question",
      "Intermediate steps",
      "Final answer"
    ],
    "play": "One solver, two lanes.",
    "mattered": "Written steps gave a model space to break a problem into parts, and later systems built on that. The steps can also contain mistakes. And the method worked because the model picked up a habit from a few examples in its prompt, with its weights frozen. About six weeks later, researchers opened models up to find the parts that do that.",
    "deeperTitle": "Prompting is not a guarantee",
    "deeper": "The numbers in the third round are GSM8K solve rates from the paper’s Table 2, for the three model families in its Figure 4. The GPT sizes are what the paper presumes them to be. The solver in the first two rounds is ours. An operation slips 3% of the time alone on a line, then 9, 16, 24, 34 and 44% as two to six share it, and a slip moves the result by 1, 2, 3 or 10. It illustrates why space to work could help. It does not explain why PaLM improved. The authors also tested other explanations on the 137-billion-parameter LaMDA, which scored 6.5% without steps and 14.3% with them. Printing dots in place of the steps scored 6.4%, and putting the reasoning after the answer scored 6.1%. So extra length alone did not help, and the steps had to come first. A visible explanation should be checked rather than assumed to reveal every internal computation.",
    "sourceNote": "Abstract and Sections 2–4: prompting method, model-scale dependence and arithmetic, commonsense and symbolic results. Table 2 and Figure 4: GSM8K scores by model size. Figure 5 and Table 6: the ablations with dots and with reasoning after the answer."
  },
  "induction-heads": {
    "headline": "The weights are frozen. So what is learning?",
    "problem": "GPT-3 could follow a pattern after a few examples in its prompt, without changing any of its learned numbers. The paper showed that this works. It did not show what happens inside the network when it does.",
    "idea": [
      "A Transformer layer holds several attention heads. Each head looks back over the text, decides how much weight every earlier token gets, and passes along what it finds. In December 2021 Nelson Elhage and colleagues took tiny attention-only models apart by hand. In models with two layers they found pairs of heads doing one job together.",
      "The first head tells each token which token came before it. The second head, called an induction head, takes the current token, looks for a place whose note matches it, and copies the token standing there. If “l” was followed by “u” earlier, then after the next “l” it says “u”.",
      "The rule never mentions a particular word, so it works on text the model has never met. That is the simplest form of learning from a prompt. In March 2022 Catherine Olsson and colleagues looked for these heads in 34 models and watched them appear during training."
    ],
    "diagram": [
      "Note the token before",
      "Two heads, one trick.",
      "Copy what came next"
    ],
    "play": "Which heads did it?",
    "mattered": "It tied a behaviour people could measure from outside to a mechanism they could point at inside. In models with more than one layer, most in-context learning arrived in one narrow stretch of training, and induction heads formed in that same stretch. The next chapter goes back to the training budget: how much text a model should read for its size.",
    "deeperTitle": "The arithmetic, and how strong the evidence is",
    "deeper": [
      "Each head computes softmax(QKᵀ) over the current and earlier places, then adds that mix of values to a running sum called the residual stream. Q, K and V are the stream multiplied by the head’s query, key and value matrices. In the game the stream has 90 numbers per place: 27 for the token, 9 for its place, 27 for the note about the previous token and 27 for votes on the next letter. The previous-token head writes the note. The induction head builds its keys from that note, so one head’s output shapes where another looks. Elhage and colleagues call this K-composition, and it needs at least two layers.",
      "The game leaves out layer normalisation and the usual scaling of scores by the size of the key. Its letter habits are invented. A head you switch off adds nothing to the stream, and the second layer is then recomputed. The paper’s published tables use a different test that keeps the later attention patterns fixed.",
      "The paper is careful about strength. For small attention-only models it reports causal evidence: remove induction heads and in-context learning drops. For its large models, up to 13 billion parameters, it ran no such removals and calls the evidence correlational. Another kind of head could have formed at the same time. The score it uses also compares loss at the 500th and 50th token, which is not the same as following a few examples.",
      "In 2025 Kayo Yin and Jacob Steinhardt removed heads from 12 models of 70 million to 7 billion parameters and tested them on few-shot tasks. Performance depended mainly on function vector heads, which carry a summary of the task, and more so in larger models. Many of those heads had started out as induction heads earlier in training."
    ],
    "sourceNote": "Olsson et al., Key Concepts and Argument 1: the definition, the 2.5 to 5 billion token window, under 0.15 and roughly 0.4 nats, the unit of loss when logarithms are natural. Argument 3: removing heads in small models. Summary of evidence: what is causal and what is correlational. Elhage et al., Two-Layer Attention-Only Transformers: how the pair works and why it rests on the start token. Yin and Steinhardt, Sections 4 and 5: few-shot tests on 12 models."
  },
  "features": {
    "headline": "One number, many meanings.",
    "problem": "Word vectors showed that a direction can carry a meaning. So researchers opened up language models hoping to find one number for each idea. Often they found the opposite. A single number inside the network would answer to several things with nothing in common, which made it a poor guide to what the model was doing.",
    "idea": [
      "In September 2022, Elhage and colleagues built a tiny network with more ideas than numbers to store them in. When the ideas were rare, training packed them in anyway, each as its own direction, and a cut-off cleaned up the overlap when each idea was read back. They called this superposition. The arrangements came out as regular shapes, including the five-way fan in this game.",
      "If ideas are directions, you can go looking for them. A sparse autoencoder learns a list of directions and rebuilds each stored pattern from only a few of them. Bricken and colleagues tried it on a one-layer model in October 2023. In May 2024, Templeton and colleagues ran it on the middle layer of Claude 3 Sonnet, with dictionaries of about 1, 4 and 34 million entries."
    ],
    "diagram": [
      "Many ideas",
      "More ideas than numbers",
      "A direction for each"
    ],
    "play": "Pack them, find them, turn one up.",
    "mattered": "One of the 34 million entries was the Golden Gate Bridge. It responded to mentions of the bridge in several languages, and to pictures of it. Held at 10 times its maximum, it had the model describing itself as the bridge, so the direction was doing something and not just lighting up. The map is far from complete. About 65% of the largest dictionary never fired in a test of 10 million tokens, and the authors think they are probably orders of magnitude short of everything in there. In 2025 the AxBench tests found that plain prompting, and several simpler methods, steered two Gemma models better than dictionaries of this kind did.",
    "deeperTitle": "The two losses behind the game",
    "deeper": "The toy model stores h = Wx and reads x′ = ReLU(Wᵀh + b). Its loss is the squared error on each idea, weighted by how much that idea counts. The game uses weights of 1, 0.8, 0.64, 0.51 and 0.41, strengths drawn evenly from 0 to 1, and a chance of 1/12 that each idea is on. Adam trains it for 3,000 steps of 256 fresh examples. Your arrows and the trained ones are scored the same way, on one fixed set of examples with each b at its best value. The dictionary has the form used in the 2024 paper: f = ReLU(Eh + c) and ĥ = d₀ + Σ fᵢdᵢ, with loss ‖h − ĥ‖² + λ Σ fᵢ‖dᵢ‖ and λ = 0.3. Holding a feature replaces fᵢ and leaves the rest of h alone, including whatever the dictionary failed to rebuild. With only two numbers you can see which neighbours get dragged along. Side effects in a model the size of Sonnet are much harder to trace, so read the five bars as a picture of this toy and not of Claude.",
    "sourceNote": "Toy Models of Superposition: the opening example with five ideas in two numbers, and the section on geometry. Scaling Monosemanticity: “Our SAE experiments” for dictionary sizes and dead features, “Influence on Behavior” for the bridge, and the limitations for what is still missing. AxBench: the abstract, for tests on Gemma-2 2B and 9B."
  },
  "reasoning": {
    "headline": "Spend time before the answer.",
    "problem": "A quick guess may be enough for a familiar question. A multi-step puzzle can benefit from trying a candidate, checking it, and trying another. That takes computation while answering, not just while training.",
    "idea": [
      "OpenAI’s o1 announcement in September 2024 described reinforcement learning for reasoning and improved performance with more training and test-time computation. Reinforcement learning adjusts behavior using rewards for outcomes. On AIME 2024, a hard math exam, o1 solved 74% of problems with one attempt each, 83% when 64 attempts voted, and 93% when a learned scorer picked from 1,000.",
      "Voting and scoring are different. A vote takes the most common answer and never learns whether it is right. A scorer is trained to guess which attempt is good. Neither has the answer key. DeepSeek-R1 (2025) did use an answer key, but in training, where rules checked the model’s final answers and turned them into rewards. When it answers you, it has to judge its own work."
    ],
    "diagram": [
      "Try many paths",
      "Something has to choose",
      "Answer"
    ],
    "play": "What does a second try buy?",
    "mattered": "Training can encourage useful reasoning behavior, while answering can spend additional compute exercising it. That second budget is real money: 64 attempts cost 64 times as much computing. The last chapter, set in 2026, looks at another cost: the memory a long conversation takes up.",
    "deeperTitle": "Learning and searching are different",
    "deeper": "R1-Zero uses Group Relative Policy Optimization and rule-based rewards on tasks where answers can be checked. R1 adds cold-start data and a multi-stage pipeline to address problems including poor readability and language mixing. The report describes performance comparable to o1-1217 on its reasoning evaluations. The number puzzle is a plain search over arithmetic moves, not either model’s method. The model you train is ours too. It has three ways of working, right about 30%, 64% and 84% of the time, and starts by using them for 60%, 30% and 10% of its tries. Each round it moves toward the tries that earned more than the average of their group, which is how R1-Zero’s method compares rewards. The two piles are drawn from answer rates we chose, with a fixed random seed. Voting settles on the most common answer, so it can only help when the right answer is the most common one. A perfect checker succeeds with probability 1 − (1 − p)^n after n attempts at success rate p. The AIME figures are averages over 15 problems: 11.1, 12.5 and 13.9 solved. The chart joins three published points and says nothing about the values between them.",
    "sourceNote": "OpenAI’s o1 announcement: AIME 2024 with one sample, a consensus of 64 and 1,000 re-ranked samples; training-time and test-time compute trends. R1 report Sections 2–3: R1-Zero, GRPO, rule-based rewards, the rise from 15.6% to 77.9% on AIME 2024 with longer answers, R1 pipeline and evaluations."
  }
};
