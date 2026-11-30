import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";
import { getFirestore, doc, setDoc, getDoc } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";

// COLOQUE SUAS CHAVES DO FIREBASE AQUI
const firebaseConfig = {
        apiKey: "AIzaSyC6fo9PVQ5nYjXRezXCo_kgC5DcbL5o8o4",
		authDomain: "corenexa-9d938.firebaseapp.com",
		projectId: "corenexa-9d938",
		storageBucket: "corenexa-9d938.firebasestorage.app",
		messagingSenderId: "342666577648",
		appId: "1:342666577648:web:775809b2f0bcac02f1a435"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// ==========================================
// MÁSCARAS E UTILITÁRIOS
// ==========================================
const aplicarMascaraCpf = (inputElement, isCampoMisto = false) => {
    if(!inputElement) return;
    
    inputElement.addEventListener('input', (e) => {
        let valor = e.target.value;

        // Se for o campo de login (misto) e o usuário digitar qualquer letra, deixa livre para o e-mail
        if (isCampoMisto && /[a-zA-Z]/.test(valor)) {
            return; 
        }

        // Se não tiver letras (ou não for campo misto), aplica a máscara de CPF
        if (!valor.includes('@')) { 
            valor = valor.replace(/\D/g, ""); // Remove o que não é número
            valor = valor.replace(/(\d{3})(\d)/, "$1.$2");
            valor = valor.replace(/(\d{3})(\d)/, "$1.$2");
            valor = valor.replace(/(\d{3})(\d{1,2})$/, "$1-$2");
            e.target.value = valor;
        }
    });
};

const gerarCredencial = (tamanho) => {
    const caracteres = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$';
    let resultado = '';
    for (let i = 0; i < tamanho; i++) {
        resultado += caracteres.charAt(Math.floor(Math.random() * caracteres.length));
    }
    return resultado;
};

// ==========================================
// LÓGICA DA PÁGINA DE LOGIN (index.html)
// ==========================================
const loginForm = document.getElementById('loginForm');
if (loginForm) {
    // Passamos 'true' no segundo parâmetro para avisar que este campo aceita e-mail
    aplicarMascaraCpf(document.getElementById('identificador'), true); 

    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = loginForm.querySelector('button');
        btn.innerText = "Aguarde..."; btn.disabled = true;

        let identificador = document.getElementById('identificador').value.trim();
        const senha = document.getElementById('senha').value;
        let emailParaLogin = identificador;

        try {
            if (!identificador.includes('@')) {
                const cpfLimpo = identificador.replace(/\D/g, '');
                const cpfSnap = await getDoc(doc(db, "cpfs_emails", cpfLimpo));
                if (cpfSnap.exists()) {
                    emailParaLogin = cpfSnap.data().emailVinculado;
                } else {
                    throw new Error("cpf-nao-encontrado");
                }
            }
            await signInWithEmailAndPassword(auth, emailParaLogin, senha);
            window.location.href = "dashboard.html";
        } catch (error) {
            btn.innerText = "Entrar"; btn.disabled = false;
            alert("Dados incorretos. Verifique as suas credenciais.");
        }
    });
}

// ==========================================
// LÓGICA DA PÁGINA DE REGISTRO (registro.html)
// ==========================================
const registroForm = document.getElementById('registroForm');
if (registroForm) {
    aplicarMascaraCpf(document.getElementById('cpf'));

    registroForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = registroForm.querySelector('button');
        btn.innerText = "Criando conta..."; btn.disabled = true;

        const nome = document.getElementById('nome').value;
        const telefone = document.getElementById('telefone').value;
        // Captura o CPF e remove todos os pontos e traços
        const cpfLimpo = document.getElementById('cpf').value.replace(/\D/g, '');
        const nascimento = document.getElementById('nascimento').value;
        const email = document.getElementById('email').value;
        const senha = document.getElementById('senha').value;

        try {
            const userCredential = await createUserWithEmailAndPassword(auth, email, senha);
            const user = userCredential.user;

            // Gera apenas a senha da aplicação de forma aleatória
            const senhaGerada = gerarCredencial(8);

            await setDoc(doc(db, "usuarios", user.uid), {
                nomeCompleto: nome, 
                telefone: telefone, 
                cpf: cpfLimpo, 
                dataNascimento: nascimento,
                email: email, 
                downloadUrl: "", 
                
                // NOVO FORMATO: Array de objetos permitindo múltiplos logins
                acessosCloud: [
                    {
                        user: cpfLimpo,
                        pass: senhaGerada
                    }
                ],
                
                statusAtivo: true, 
                criadoEm: new Date().toISOString()
            });

            await setDoc(doc(db, "cpfs_emails", cpfLimpo), { emailVinculado: email });

            alert("Conta criada com sucesso!");
            window.location.href = "index.html";
        } catch (error) {
            btn.innerText = "Criar Conta"; btn.disabled = false;
            alert("Erro ao criar conta. " + (error.code === 'auth/email-already-in-use' ? "E-mail já em uso." : error.message));
        }
    });
}

// ==========================================
// LÓGICA DA RECUPERAÇÃO DE SENHA (recuperar-senha.html)
// ==========================================
const recuperarForm = document.getElementById('recuperarForm');
if (recuperarForm) {
    recuperarForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('email').value;
        const btn = recuperarForm.querySelector('button');
        btn.innerText = "Enviando..."; btn.disabled = true;

        try {
            await sendPasswordResetEmail(auth, email);
            recuperarForm.style.display = 'none';
            document.getElementById('mensagemSucesso').style.display = 'block';
        } catch (error) {
            btn.innerText = "Enviar Link"; btn.disabled = false;
            alert("Erro ao enviar. Verifique se o e-mail está correto.");
        }
    });
}

// ==========================================
// LÓGICA DO DASHBOARD (dashboard.html)
// ==========================================
if (window.location.pathname.includes("dashboard")) {
    
    // Função auxiliar para colocar os pontos e traço no CPF apenas para exibição visual
    const formatarCpfParaExibicao = (cpf) => {
        if (!cpf) return 'Aguardando liberação...';
        let v = cpf.replace(/\D/g, ""); // Garante que só existam números
        if (v.length === 11) {
            return v.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
        }
        return cpf; // Caso não seja um CPF padrão de 11 dígitos, mostra o texto puro
    };

    onAuthStateChanged(auth, async (user) => {
        if (user) {
            const docSnap = await getDoc(doc(db, "usuarios", user.uid));
            if (docSnap.exists()) {
                const dados = docSnap.data();
                
                // 1. Preenche a aba "Dados Cadastrais"
                document.getElementById('lbl-nome').innerText = dados.nomeCompleto || '-';
                document.getElementById('lbl-cpf').innerText = formatarCpfParaExibicao(dados.cpf);
                document.getElementById('lbl-email').innerText = dados.email || '-';
                
                // 2. Preenche a aba "Acesso Core Cloud" (Dinâmico para múltiplos acessos)
                const containerAcessos = document.getElementById('container-acessos');
                if (containerAcessos) {
                    containerAcessos.innerHTML = ''; // Limpa o container antes de renderizar

                    // Verifica se o usuário possui o array "acessosCloud" no Firestore
                    if (dados.acessosCloud && Array.isArray(dados.acessosCloud) && dados.acessosCloud.length > 0) {
                        
                        // Itera sobre a lista gerando um cartão para cada acesso
                        dados.acessosCloud.forEach((acesso, index) => {
                            const card = document.createElement('div');
                            card.className = 'dash-card';
                            card.style.marginBottom = '20px'; // Espaçamento entre os cartões
                            
                            card.innerHTML = `
                                <h3>Credenciais de Integração - Acesso 0${index + 1}</h3>
                                <div class="info-row"><div class="info-label">Usuário:</div><div class="info-value">${acesso.user}</div></div>
                                <div class="info-row"><div class="info-label">Senha:</div><div class="info-value">${acesso.pass}</div></div>
                            `;
                            containerAcessos.appendChild(card);
                        });

                    } 
                    // Fallback de segurança (Legado): Se não tiver o array, exibe os campos antigos
                    else if (dados.coreUser) {
                        const card = document.createElement('div');
                        card.className = 'dash-card';
                        card.innerHTML = `
                            <h3>Credenciais de Integração</h3>
                            <div class="info-row"><div class="info-label">Usuário:</div><div class="info-value">${formatarCpfParaExibicao(dados.coreUser)}</div></div>
                            <div class="info-row"><div class="info-label">Senha:</div><div class="info-value">${dados.corePassword || 'Aguardando liberação...'}</div></div>
                        `;
                        containerAcessos.appendChild(card);
                    } 
                    // Caso o usuário não tenha absolutamente nenhum acesso configurado
                    else {
                        containerAcessos.innerHTML = `
                            <div class="dash-card">
                                <h3>Nenhum acesso liberado</h3>
                                <p>Sua conta ainda está aguardando o provisionamento do ambiente.</p>
                            </div>
                        `;
                    }
                }
                
                // 3. Preenche a aba de Download
                const btnDownload = document.getElementById('btnDownload');
                if (btnDownload) {
                    btnDownload.href = dados.downloadUrl || "#";
                    if (!dados.downloadUrl) {
                        btnDownload.innerText = "Instalador Indisponível";
                        btnDownload.style.background = "#94a3b8";
                        btnDownload.style.pointerEvents = "none";
                    }
                }
            }
        } else {
            window.location.href = "index.html";
        }
    });

    // Funções globais para alternar os menus laterais
    window.switchMenu = (menuId) => {
        document.querySelectorAll('.main-content section').forEach(sec => sec.classList.remove('active'));
        document.querySelectorAll('.sidebar nav a').forEach(a => a.classList.remove('active'));
        document.getElementById('sessao-' + menuId).classList.add('active');
        document.getElementById('menu-' + menuId).classList.add('active');
    };

    window.logout = () => {
        signOut(auth).then(() => window.location.href = "index.html");
    };

	window.abrirCoreCloud = async () => {
        const user = auth.currentUser;
        if (!user) {
            alert("Sessão expirada. Faça login novamente.");
            window.location.href = "index.html";
            return;
        }

        const btnMenu = document.getElementById('menu-acesso');
        const textoOriginal = btnMenu.innerText;
        btnMenu.innerText = "Conectando...";

        // Abre a aba antes do fetch para o navegador não bloquear como pop-up
        const novaAba = window.open("", "_blank");

        try {
            const idToken = await user.getIdToken();
            const resp = await fetch("https://auth.corenexa.com.br/acessar-nuvem", {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${idToken}`,
                    "Content-Type": "application/json"
                }
            });

            const data = await resp.json();

            if (resp.ok && data.url) {
                novaAba.location.href = data.url;
            } else {
                novaAba.close();
                alert(data.error || "Não foi possível conectar ao servidor.");
            }
        } catch (err) {
            novaAba.close();
            alert("Erro ao comunicar com o servidor de autenticação.");
        } finally {
            btnMenu.innerText = textoOriginal;
        }
    };
}

