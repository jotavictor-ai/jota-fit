// Curadoria dos exercícios mais comuns: como a academia brasileira chama cada um.
// `ext` = catalog_external_id do export da Praxis (estável entre exports).
// - name: troca a tradução automática do dataset ("Lever deitado mesa flexora" -> "Mesa flexora").
// - aliases: apelidos que a busca acha ("puxador", "pulley", "voador"...).
// - primary/secondary: corrige o músculo-alvo quando o dataset destoa do uso na academia
//   (ex.: leg press e agachamento entram em Quadríceps, stiff em Posterior de coxa).
// - tracking: corrige o tipo de registro (front lever e prancha são por tempo).
// A ordem aqui é a ordem de "mais comum primeiro" dentro de cada grupo.

export const CURATED = [
  // ---------- Peito ----------
  { ext: '0025', name: 'Supino reto com barra', aliases: ['supino reto', 'supino', 'supino barra', 'supino livre', 'bench press'] },
  { ext: '0289', name: 'Supino reto com halteres', aliases: ['supino halter', 'supino com halteres', 'supino reto halter'] },
  { ext: '0047', name: 'Supino inclinado com barra', aliases: ['supino inclinado', 'supino inclinado barra'] },
  { ext: '0314', name: 'Supino inclinado com halteres', aliases: ['supino inclinado halter'] },
  { ext: '0033', name: 'Supino declinado com barra', aliases: ['supino declinado'] },
  { ext: '0576', name: 'Supino na máquina', aliases: ['chest press', 'supino máquina', 'supino articulado', 'peitoral máquina'] },
  { ext: '0748', name: 'Supino no smith', aliases: ['supino smith'] },
  { ext: '0596', name: 'Voador (peck deck)', aliases: ['voador', 'peck deck', 'pec deck', 'crucifixo na máquina', 'crucifixo máquina', 'fly máquina'] },
  { ext: '0308', name: 'Crucifixo com halteres', aliases: ['crucifixo', 'crucifixo reto', 'fly'] },
  { ext: '0319', name: 'Crucifixo inclinado com halteres', aliases: ['crucifixo inclinado'] },
  { ext: '0155', name: 'Crossover na polia', aliases: ['crossover', 'cross over', 'crucifixo na polia', 'crucifixo no cabo'] },
  { ext: '0188', name: 'Crucifixo na polia', aliases: ['crucifixo polia', 'peitoral na polia'] },
  { ext: '0662', name: 'Flexão de braço', aliases: ['flexão', 'flexões', 'apoio', 'push-up', 'push up'] },
  { ext: '0493', name: 'Flexão inclinada', aliases: ['flexão no banco', 'flexão com mãos no banco'] },
  { ext: '1311', name: 'Flexão aberta', aliases: ['flexão pegada aberta'] },
  { ext: '0251', name: 'Paralelas (peito)', aliases: ['paralela', 'paralelas', 'mergulho', 'dip', 'mergulho nas paralelas'] },
  { ext: '0375', name: 'Pullover com halter', aliases: ['pullover', 'pull over'] },

  // ---------- Costas ----------
  {
    ext: '0198',
    name: 'Puxada alta',
    aliases: ['puxada alta', 'puxada', 'pulley', 'pulley frente', 'puxador', 'puxada frontal', 'puxada aberta', 'pulldown', 'lat pulldown'],
  },
  { ext: '2616', name: 'Puxada com triângulo', aliases: ['puxada triângulo', 'puxada fechada', 'pulley triângulo', 'puxada neutra'] },
  { ext: '0861', name: 'Remada baixa', aliases: ['remada baixa', 'remada sentada', 'remada no cabo', 'remada na polia', 'seated row'] },
  { ext: '1350', name: 'Remada sentada na máquina', aliases: ['remada máquina', 'remada articulada', 'remada na máquina'] },
  { ext: '0027', name: 'Remada curvada com barra', aliases: ['remada curvada', 'remada com barra'] },
  { ext: '0293', name: 'Remada curvada com halteres', aliases: ['remada curvada halter'] },
  { ext: '0292', name: 'Remada unilateral com halter (serrote)', aliases: ['serrote', 'remada serrote', 'remada unilateral', 'remada um braço'] },
  { ext: '1349', name: 'Remada cavalinho', aliases: ['cavalinho', 'remada cavalinho', 'remada t', 't-bar row'] },
  { ext: '0652', name: 'Barra fixa', aliases: ['barra fixa', 'barra', 'barra pronada', 'pull-up', 'pull up'] },
  { ext: '1326', name: 'Barra fixa supinada', aliases: ['barra supinada', 'chin-up', 'chin up'] },
  { ext: '0017', name: 'Barra fixa no gravitron', aliases: ['gravitron', 'barra assistida', 'barra fixa assistida'] },
  { ext: '0970', name: 'Barra fixa com elástico', aliases: ['barra com elástico', 'barra assistida com elástico'], tracking: 'reps' },
  { ext: '0499', name: 'Remada australiana', aliases: ['australiana', 'remada invertida', 'inverted row'] },
  { ext: '0688', name: 'Barra escapular', aliases: ['scap pull-up', 'scapular pull-up', 'escapular na barra'] },
  { ext: '0032', name: 'Levantamento terra', aliases: ['terra', 'levantamento terra', 'terra convencional', 'deadlift'] },
  { ext: '0117', name: 'Levantamento terra sumô', aliases: ['terra sumô', 'sumô', 'sumo deadlift'] },
  { ext: '0489', name: 'Hiperextensão lombar', aliases: ['hiperextensão', 'extensão lombar', 'banco romano', 'lombar'] },
  { ext: '0095', name: 'Encolhimento com barra', aliases: ['encolhimento', 'trapézio', 'shrug'] },
  { ext: '0406', name: 'Encolhimento com halteres', aliases: ['encolhimento halter'] },

  // ---------- Ombros ----------
  { ext: '0334', name: 'Elevação lateral com halteres', aliases: ['elevação lateral', 'lateral', 'abdução de ombro'] },
  { ext: '0178', name: 'Elevação lateral na polia', aliases: ['elevação lateral polia', 'lateral no cabo'] },
  { ext: '0310', name: 'Elevação frontal com halteres', aliases: ['elevação frontal', 'frontal'] },
  { ext: '0405', name: 'Desenvolvimento com halteres', aliases: ['desenvolvimento', 'desenvolvimento halter', 'desenvolvimento sentado', 'shoulder press'] },
  { ext: '0091', name: 'Desenvolvimento com barra', aliases: ['desenvolvimento barra', 'desenvolvimento militar', 'military press'] },
  { ext: '0603', name: 'Desenvolvimento na máquina', aliases: ['desenvolvimento máquina', 'desenvolvimento articulado'] },
  { ext: '0765', name: 'Desenvolvimento no smith', aliases: ['desenvolvimento smith'] },
  { ext: '2137', name: 'Desenvolvimento Arnold', aliases: ['arnold', 'arnold press'] },
  { ext: '0380', name: 'Crucifixo inverso com halteres', aliases: ['crucifixo inverso', 'elevação posterior', 'posterior de ombro', 'deltoide posterior'] },
  { ext: '0602', name: 'Voador inverso', aliases: ['peck deck inverso', 'voador invertido', 'crucifixo inverso na máquina'] },
  { ext: '0203', name: 'Face pull', aliases: ['face pull', 'puxada para o rosto', 'face pull na corda'] },
  { ext: '0120', name: 'Remada alta com barra', aliases: ['remada alta'] },

  // ---------- Bíceps ----------
  { ext: '0031', name: 'Rosca direta com barra', aliases: ['rosca direta', 'rosca', 'rosca barra', 'rosca com barra'] },
  { ext: '0447', name: 'Rosca direta com barra W', aliases: ['rosca w', 'rosca barra w', 'rosca ez'] },
  { ext: '0294', name: 'Rosca direta com halteres', aliases: ['rosca halter', 'rosca simultânea'] },
  { ext: '0285', name: 'Rosca alternada', aliases: ['rosca alternada', 'alternada'] },
  { ext: '0313', name: 'Rosca martelo', aliases: ['martelo', 'rosca martelo', 'hammer curl'] },
  { ext: '0070', name: 'Rosca Scott com barra', aliases: ['rosca scott', 'scott'] },
  { ext: '0297', name: 'Rosca concentrada', aliases: ['concentrada', 'rosca concentrada'] },
  { ext: '0868', name: 'Rosca na polia', aliases: ['rosca polia', 'rosca no cabo'] },
  { ext: '0315', name: 'Rosca inclinada com halteres', aliases: ['rosca inclinada', 'rosca no banco inclinado'] },
  { ext: '0080', name: 'Rosca inversa com barra', aliases: ['rosca inversa', 'rosca pronada'] },

  // ---------- Tríceps ----------
  { ext: '0201', name: 'Tríceps na polia (pulley)', aliases: ['tríceps pulley', 'tríceps polia', 'tríceps barra', 'tríceps no cabo', 'pushdown'] },
  { ext: '0200', name: 'Tríceps corda', aliases: ['tríceps corda', 'corda', 'pushdown corda'] },
  { ext: '0241', name: 'Tríceps com barra V', aliases: ['tríceps v', 'tríceps barra v', 'tríceps triângulo'] },
  { ext: '0060', name: 'Tríceps testa', aliases: ['testa', 'tríceps testa', 'skull crusher'] },
  { ext: '2188', name: 'Tríceps francês com halter', aliases: ['francês', 'tríceps francês', 'tríceps nuca'] },
  { ext: '0194', name: 'Tríceps francês na polia', aliases: ['francês na polia', 'tríceps acima da cabeça', 'overhead'] },
  { ext: '0333', name: 'Tríceps coice com halter', aliases: ['coice', 'tríceps coice', 'kickback'] },
  { ext: '0129', name: 'Mergulho no banco', aliases: ['tríceps banco', 'tríceps no banco', 'mergulho banco', 'paralela no banco'] },
  { ext: '0814', name: 'Paralelas (tríceps)', aliases: ['paralela tríceps', 'mergulho tríceps'] },
  { ext: '0283', name: 'Flexão diamante', aliases: ['diamante', 'flexão diamante'] },
  { ext: '0259', name: 'Flexão fechada', aliases: ['flexão fechada', 'flexão pegada fechada'] },

  // ---------- Antebraço ----------
  { ext: '0126', name: 'Rosca de punho com barra', aliases: ['rosca punho', 'flexão de punho', 'antebraço'] },
  { ext: '0082', name: 'Rosca de punho inversa com barra', aliases: ['extensão de punho', 'rosca punho inversa'] },
  { ext: '2133', name: 'Caminhada do fazendeiro', aliases: ['farmer walk', 'farmers walk', 'fazendeiro'], primary: ['forearm', 'trapezius'] },

  // ---------- Quadríceps ----------
  {
    ext: '0043',
    name: 'Agachamento livre com barra',
    aliases: ['agachamento', 'agachamento livre', 'agachamento barra', 'squat'],
    primary: ['quadriceps', 'gluteal'],
  },
  { ext: '0739', name: 'Leg press 45°', aliases: ['leg press', 'leg', 'leg 45', 'leg press 45'], primary: ['quadriceps', 'gluteal'] },
  { ext: '0743', name: 'Agachamento hack', aliases: ['hack', 'hack squat', 'agachamento hack'], primary: ['quadriceps', 'gluteal'] },
  { ext: '0585', name: 'Cadeira extensora', aliases: ['extensora', 'cadeira extensora', 'leg extension'] },
  { ext: '0770', name: 'Agachamento no smith', aliases: ['agachamento smith', 'agachamento guiado'], primary: ['quadriceps', 'gluteal'] },
  { ext: '0042', name: 'Agachamento frontal', aliases: ['agachamento frontal', 'front squat'], primary: ['quadriceps', 'gluteal'] },
  { ext: '1760', name: 'Agachamento goblet', aliases: ['goblet', 'agachamento taça'] },
  { ext: '0410', name: 'Agachamento búlgaro', aliases: ['búlgaro', 'agachamento búlgaro', 'bulgarian split squat'] },
  { ext: '0336', name: 'Afundo com halteres', aliases: ['afundo', 'avanço', 'lunge'], primary: ['quadriceps', 'gluteal'] },
  { ext: '1460', name: 'Passada (afundo andando)', aliases: ['passada', 'afundo andando', 'walking lunge'], primary: ['quadriceps', 'gluteal'] },
  { ext: '0054', name: 'Afundo com barra', aliases: ['afundo barra'], primary: ['quadriceps', 'gluteal'] },
  { ext: '0431', name: 'Subida no banco (step-up)', aliases: ['step up', 'subida no banco', 'subida no step'] },
  { ext: '1489', name: 'Agachamento sissy', aliases: ['sissy'] },

  // ---------- Posterior de coxa ----------
  { ext: '0586', name: 'Mesa flexora', aliases: ['mesa flexora', 'flexora', 'flexora deitada', 'leg curl'] },
  { ext: '0599', name: 'Cadeira flexora', aliases: ['cadeira flexora', 'flexora sentada'] },
  { ext: '0432', name: 'Stiff com halteres', aliases: ['stiff', 'stiff halter'], primary: ['hamstring', 'gluteal'] },
  { ext: '0116', name: 'Stiff com barra', aliases: ['stiff', 'stiff barra'], primary: ['hamstring', 'gluteal'] },
  { ext: '0085', name: 'Levantamento terra romeno', aliases: ['terra romeno', 'romeno', 'rdl'], primary: ['hamstring', 'gluteal'] },
  { ext: '1459', name: 'Levantamento terra romeno com halteres', aliases: ['romeno halter', 'terra romeno halter'], primary: ['hamstring', 'gluteal'] },
  { ext: '0044', name: 'Bom dia (good morning)', aliases: ['good morning', 'bom dia'] },

  // ---------- Glúteos ----------
  { ext: '1409', name: 'Ponte de glúteo com barra', aliases: ['elevação pélvica', 'hip thrust', 'ponte', 'ponte de glúteo'] },
  { ext: '0597', name: 'Cadeira abdutora', aliases: ['abdutora', 'cadeira abdutora', 'abdução de quadril'] },
  { ext: '0598', name: 'Cadeira adutora', aliases: ['adutora', 'cadeira adutora', 'adução de quadril'] },
  { ext: '0549', name: 'Kettlebell swing', aliases: ['swing', 'balanço com kettlebell'] },

  // ---------- Panturrilha ----------
  { ext: '0605', name: 'Panturrilha em pé', aliases: ['panturrilha em pé', 'gêmeos em pé', 'panturrilha', 'gêmeos'] },
  { ext: '0594', name: 'Panturrilha sentado', aliases: ['panturrilha sentado', 'gêmeos sentado', 'sóleo'] },
  { ext: '1391', name: 'Panturrilha no leg press', aliases: ['panturrilha leg press', 'gêmeos no leg'] },
  { ext: '1373', name: 'Panturrilha em pé sem carga', aliases: ['elevação de panturrilha', 'panturrilha livre'] },

  // ---------- Abdômen ----------
  { ext: '0274', name: 'Abdominal supra', aliases: ['abdominal', 'supra', 'abdominal supra', 'crunch'] },
  { ext: '0620', name: 'Abdominal infra (elevação de pernas)', aliases: ['infra', 'abdominal infra', 'elevação de pernas'] },
  { ext: '0472', name: 'Elevação de pernas na barra', aliases: ['abdominal na barra', 'infra na barra', 'elevação de pernas suspenso'], tracking: 'reps' },
  { ext: '0175', name: 'Abdominal na polia', aliases: ['abdominal polia', 'abdominal na corda', 'crunch na polia'] },
  { ext: '2135', name: 'Prancha com carga', aliases: ['prancha', 'prancha com peso', 'prancha abdominal'], tracking: 'duration' },
  { ext: '0464', name: 'Prancha com rotação', aliases: ['prancha rotação'] },
  { ext: '0687', name: 'Rotação russa', aliases: ['russian twist', 'giro russo'] },
  { ext: '0277', name: 'Abdominal declinado', aliases: ['abdominal no banco declinado'] },
  { ext: '0735', name: 'Abdominal completo (sit-up)', aliases: ['sit-up', 'sit up', 'abdominal completo'] },
  { ext: '0276', name: 'Dead bug', aliases: ['inseto morto'] },

  // ---------- Cardio ----------
  { ext: '0685', name: 'Corrida', aliases: ['corrida', 'correr', 'esteira', 'run'] },
  { ext: '3666', name: 'Caminhada na esteira inclinada', aliases: ['esteira', 'caminhada', 'esteira inclinada'] },
  { ext: '0798', name: 'Bicicleta ergométrica', aliases: ['bike', 'bicicleta', 'ergométrica', 'spinning'] },
  { ext: '2141', name: 'Elíptico (transport)', aliases: ['elíptico', 'transport'] },
  { ext: '2612', name: 'Pular corda', aliases: ['corda', 'pular corda', 'jump rope'] },
  { ext: '1160', name: 'Burpee', aliases: ['burpee'] },
  { ext: '0630', name: 'Escalador (mountain climber)', aliases: ['escalador', 'mountain climber'] },

  // ---------- Calistenia e skills ----------
  { ext: '0631', name: 'Muscle-up', aliases: ['muscle up'] },
  { ext: '3296', name: 'Front lever', aliases: ['front lever', 'alavanca frontal'], primary: ['upper-back', 'abs'], tracking: 'duration' },
  { ext: '3297', name: 'Back lever', aliases: ['back lever'], tracking: 'duration' },
  { ext: '3302', name: 'Parada de mão', aliases: ['parada de mão', 'handstand', 'bananeira'], primary: ['front-deltoids', 'triceps'], tracking: 'duration' },
  { ext: '0471', name: 'Flexão em parada de mão (HSPU)', aliases: ['hspu', 'handstand push-up', 'flexão na parada de mão'], primary: ['front-deltoids', 'triceps'] },
  { ext: '3419', name: 'L-sit no chão', aliases: ['l-sit', 'l sit', 'esquadro'], secondary: ['triceps', 'quadriceps'], primary: ['abs'], tracking: 'duration' },
  { ext: '1759', name: 'Agachamento pistol', aliases: ['pistol', 'pistol squat', 'agachamento unilateral'], primary: ['quadriceps', 'gluteal'] },
  { ext: '3300', name: 'Planche lean', aliases: ['planche', 'lean planche'], primary: ['front-deltoids', 'chest'], tracking: 'duration' },

  // ---------- Progressões da árvore de skills (fase 11) ----------
  // Os exercícios que as skills indicam: nome como se fala no treino (a tradução automática dizia "Kneeling
  // flexão", "Unilateral leg bridge com outstretched leg"...). Isometria da planche, do V-sit e da bandeira é
  // por tempo. Nenhum nome aqui repete o de um exercício próprio da Praxis (a migração segue igual).
  { ext: '0659', name: 'Flexão na parede', aliases: ['flexão em pé', 'wall push-up'] },
  { ext: '3211', name: 'Flexão com joelhos no chão', aliases: ['flexão ajoelhado', 'kneeling push-up'] },
  { ext: '2398', name: 'Flexão fechada com joelhos no chão', aliases: ['flexão fechada ajoelhado'] },
  { ext: '0725', name: 'Flexão com um braço', aliases: ['one arm push-up', 'flexão unilateral'] },
  { ext: '3294', name: 'Flexão arqueira (archer)', aliases: ['archer push-up', 'flexão archer'] },
  { ext: '3145', name: 'Flexão plus', aliases: ['push-up plus', 'flexão escapular'] },
  { ext: '3293', name: 'Barra arqueira (archer)', aliases: ['archer pull-up', 'barra archer'] },
  { ext: '1429', name: 'Barra fixa aberta', aliases: ['barra pegada aberta', 'wide grip pull-up'] },
  { ext: '3418', name: 'Barra em L (L-sit pull-up)', aliases: ['l-sit pull-up', 'barra em l'] },
  { ext: '0638', name: 'Barra supinada com um braço', aliases: ['one arm chin-up', 'barra com um braço'] },
  { ext: '2300', name: 'Remada australiana com joelhos dobrados', aliases: ['remada australiana fácil'] },
  { ext: '3166', name: 'Remada em pé (peso do corpo)', aliases: ['remada no batente', 'remada em pé'] },
  { ext: '2462', name: 'Paralela na barra reta', aliases: ['straight bar dip', 'paralela na barra'] },
  { ext: '3012', name: 'Paralela escapular', aliases: ['scapula dips', 'escápula na paralela'] },
  { ext: '3544', name: 'Prancha lateral inclinada', aliases: ['prancha lateral', 'side plank'] },
  { ext: '3304', name: 'Skin the cat', aliases: ['skin the cat', 'volta na barra'] },
  { ext: '3295', name: 'Front lever (repetições)', aliases: ['front lever reps', 'front lever row'] },
  { ext: '3299', name: 'Planche completa', aliases: ['full planche'], tracking: 'duration' },
  { ext: '3298', name: 'Straddle planche', aliases: ['planche afastada'], tracking: 'duration' },
  { ext: '3301', name: 'Frog planche', aliases: ['planche sapo'], tracking: 'duration' },
  { ext: '3420', name: 'V-sit no chão', aliases: ['v-sit', 'v sit'], tracking: 'duration' },
  { ext: '3303', name: 'Bandeira humana', aliases: ['human flag', 'flag', 'bandeira'], tracking: 'duration' },
  { ext: '3470', name: 'Afundo à frente', aliases: ['afundo', 'forward lunge', 'avanço'] },
  { ext: '2368', name: 'Afundo parado (split squat)', aliases: ['split squat', 'afundo parado'] },
  { ext: '3645', name: 'Ponte de glúteo unilateral', aliases: ['ponte unilateral', 'single leg glute bridge'] },
  { ext: '3013', name: 'Ponte de glúteo no chão', aliases: ['ponte de glúteo', 'glute bridge'] },
  { ext: '3561', name: 'Ponte de glúteo com marcha', aliases: ['glute bridge march'] },
  { ext: '0473', name: 'Pike pendurado', aliases: ['hanging pike', 'pike na barra'] },
]
