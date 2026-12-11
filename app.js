import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js";
import {
    getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword,
    sendPasswordResetEmail, onAuthStateChanged, signOut,
    setPersistence, browserSessionPersistence
} from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";
import { getFirestore, doc, setDoc, getDoc } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";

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
    if (!inputElement) return;

    inputElement.addEventListener('input', (e) => {
        let valor = e.target.value;

        if (isCampoMisto && /[a-zA-Z]/.test(valor)) {
            return;
        }

        if (!valor.includes('@')) {
            valor = valor.replace(/\D/g, "");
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
    aplicarMascaraCpf(document.getElementById('identificador'), true);

    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = loginForm.querySelector('button');
        btn.innerText = "Aguarde...";
        btn.disabled = true;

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
            await setPersistence(auth, browserSessionPersistence);
            await signInWithEmailAndPassword(auth, emailParaLogin, senha);
            window.location.href = "dashboard.html";
        } catch (error) {
            btn.innerText = "Entrar";
            btn.disabled = false;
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
        btn.innerText = "Criando conta...";
        btn.disabled = true;

        const nome = document.getElementById('nome').value;
        const telefone = document.getElementById('telefone').value;
        const cpfLimpo = document.getElementById('cpf').value.replace(/\D/g, '');
        const email = document.getElementById('email').value;
        const senha = document.getElementById('senha').value;

        try {
            const userCredential = await createUserWithEmailAndPassword(auth, email, senha);
            const user = userCredential.user;
            const senhaGerada = gerarCredencial(8);

            await setDoc(doc(db, "usuarios", user.uid), {
                nomeCompleto: nome,
                telefone: telefone,
                cpf: cpfLimpo,
                email: email,
                rdpUser: cpfLimpo,
                rdpPass: senhaGerada,
                ipServidor: "",
                statusAtivo: true,
                criadoEm: new Date().toISOString()
            });

            await setDoc(doc(db, "cpfs_emails", cpfLimpo), { emailVinculado: email });

            alert("Conta criada com sucesso!");
            window.location.href = "index.html";
        } catch (error) {
            btn.innerText = "Criar Conta";
            btn.disabled = false;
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
        btn.innerText = "Enviando...";
        btn.disabled = true;

        try {
            await sendPasswordResetEmail(auth, email);
            recuperarForm.style.display = 'none';
            document.getElementById('mensagemSucesso').style.display = 'block';
        } catch (error) {
            btn.innerText = "Enviar Link";
            btn.disabled = false;
            alert("Erro ao enviar. Verifique se o e-mail está correto.");
        }
    });
}

// ==========================================
// LÓGICA DO DASHBOARD (dashboard.html)
// ==========================================
if (window.location.pathname.includes("dashboard")) {
    let cacheUsuariosAdmin = [];

    const formatarCpfParaExibicao = (cpf) => {
        if (!cpf) return 'Aguardando liberação...';
        let v = cpf.replace(/\D/g, "");
        if (v.length === 11) {
            return v.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
        }
        return cpf;
    };

    onAuthStateChanged(auth, async (user) => {
        if (user) {
            const docSnap = await getDoc(doc(db, "usuarios", user.uid));
            if (docSnap.exists()) {
                const dados = docSnap.data();

                document.getElementById('lbl-nome').innerText = dados.nomeCompleto || '-';
                document.getElementById('lbl-cpf').innerText = formatarCpfParaExibicao(dados.cpf);
                document.getElementById('lbl-email').innerText = dados.email || '-';

                if (dados.isAdmin === true) {
                    const menuAdmin = document.getElementById('menu-admin');
                    if (menuAdmin) menuAdmin.style.display = 'block';
                    carregarUsuariosAdmin();
                }
            }
        } else {
            window.location.href = "index.html";
        }
    });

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

    // ==========================================
    // PAINEL ADMINISTRATIVO
    // ==========================================
    window.carregarUsuariosAdmin = async () => {
        const user = auth.currentUser;
        const tbody = document.getElementById('tbody-admin-usuarios');
        if (!user || !tbody) return;

        tbody.innerHTML = '<tr><td colspan="5">Carregando...</td></tr>';

        try {
            const idToken = await user.getIdToken(true);
            const resp = await fetch("https://auth.corenexa.com.br/admin/usuarios", {
                headers: { "Authorization": `Bearer ${idToken}` }
            });
            const data = await resp.json();

            if (!resp.ok) {
                tbody.innerHTML = `<tr><td colspan="5">${data.error || "Sem permissão."}</td></tr>`;
                return;
            }

            cacheUsuariosAdmin = data.usuarios || [];
            renderizarTabelaAdmin(cacheUsuariosAdmin);
        } catch (err) {
            tbody.innerHTML = '<tr><td colspan="5">Erro ao conectar na API administrativa.</td></tr>';
        }
    };

    function renderizarTabelaAdmin(lista) {
        const tbody = document.getElementById('tbody-admin-usuarios');
        tbody.innerHTML = '';

        if (lista.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5">Nenhum usuário encontrado.</td></tr>';
            return;
        }

        lista.forEach((u) => {
            const tr = document.createElement('tr');

            const tdCliente = document.createElement('td');
            const strong = document.createElement('strong');
            strong.textContent = u.nomeCompleto || '-';
            const small = document.createElement('small');
            small.style.display = 'block';
            small.style.color = '#64748b';
            small.textContent = u.email;
            tdCliente.append(strong, small);

            const tdGrupo = document.createElement('td');
            tdGrupo.textContent = `${u.grupo || 'Sem grupo'} (${u.ipServidor || 'Padrão'})`;

            const tdRdp = document.createElement('td');
            tdRdp.textContent = u.rdpUser || 'Não associado';

            const tdStatus = document.createElement('td');
            const badge = document.createElement('span');
            badge.className = u.statusAtivo ? 'badge-ativo' : 'badge-inativo';
            badge.textContent = u.statusAtivo ? 'Ativo' : 'Inativo';
            tdStatus.appendChild(badge);
            if (u.isAdmin) {
                const badgeAdm = document.createElement('span');
                badgeAdm.className = 'badge-admin';
                badgeAdm.textContent = 'Admin';
                tdStatus.appendChild(badgeAdm);
            }

            const tdAcao = document.createElement('td');
            tdAcao.style.display = 'flex';
            tdAcao.style.gap = '6px';

            const btnEditar = document.createElement('button');
            btnEditar.className = 'btn-admin-sm';
            btnEditar.textContent = 'Editar';
            btnEditar.onclick = () => abrirModalAdmin(u);

            const btnExcluir = document.createElement('button');
            btnExcluir.className = 'btn-danger-sm';
            btnExcluir.textContent = 'Excluir';
            btnExcluir.onclick = () => excluirUsuarioAdmin(u);

            tdAcao.append(btnEditar, btnExcluir);

            tr.append(tdCliente, tdGrupo, tdRdp, tdStatus, tdAcao);
            tbody.appendChild(tr);
        });
    }

    const inputBusca = document.getElementById('busca-admin');
    if (inputBusca) {
        inputBusca.addEventListener('input', (e) => {
            const termo = e.target.value.toLowerCase();
            const filtrados = cacheUsuariosAdmin.filter((u) =>
                (u.nomeCompleto || '').toLowerCase().includes(termo) ||
                (u.email || '').toLowerCase().includes(termo) ||
                (u.grupo || '').toLowerCase().includes(termo) ||
                (u.rdpUser || '').toLowerCase().includes(termo)
            );
            renderizarTabelaAdmin(filtrados);
        });
    }

    function abrirModalAdmin(u) {
        document.getElementById('modal-titulo').textContent = `Editar: ${u.nomeCompleto || u.email}`;
        document.getElementById('edit-uid').value = u.uid;
        document.getElementById('edit-grupo').value = u.grupo || '';
        document.getElementById('edit-ip').value = u.ipServidor || '';
        document.getElementById('edit-rdp-user').value = u.rdpUser || '';
        document.getElementById('edit-rdp-pass').value = u.rdpPass || '';
        document.getElementById('edit-remote-app').value = u.remoteApp || '';
        document.getElementById('edit-ativo').checked = u.statusAtivo;
        document.getElementById('edit-admin').checked = u.isAdmin;
        document.getElementById('modal-admin').style.display = 'flex';
    }

    window.fecharModalAdmin = () => {
        document.getElementById('modal-admin').style.display = 'none';
    };

    window.salvarUsuarioAdmin = async () => {
        const user = auth.currentUser;
        if (!user) return;

        const btn = document.getElementById('btn-salvar-admin');
        btn.disabled = true;
        btn.textContent = 'Salvando...';

        const uid = document.getElementById('edit-uid').value;
        const payload = {
            grupo: document.getElementById('edit-grupo').value,
            ipServidor: document.getElementById('edit-ip').value,
            rdpUser: document.getElementById('edit-rdp-user').value,
            rdpPass: document.getElementById('edit-rdp-pass').value,
            remoteApp: document.getElementById('edit-remote-app').value,
            statusAtivo: document.getElementById('edit-ativo').checked,
            isAdmin: document.getElementById('edit-admin').checked
        };

        try {
            const idToken = await user.getIdToken(true);
            const resp = await fetch(`https://auth.corenexa.com.br/admin/usuarios/${uid}`, {
                method: "PUT",
                headers: {
                    "Authorization": `Bearer ${idToken}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(payload)
            });

            if (resp.ok) {
                fecharModalAdmin();
                carregarUsuariosAdmin();
            } else {
                const err = await resp.json();
                alert(err.error || "Erro ao salvar alterações.");
            }
        } catch (err) {
            alert("Erro de comunicação com o servidor.");
        } finally {
            btn.disabled = false;
            btn.textContent = 'Salvar Alterações';
        }
    };

    window.excluirUsuarioAdmin = async (u) => {
        const user = auth.currentUser;
        if (!user) return;

        const confirmou = confirm(
            `Tem certeza que deseja excluir permanentemente a conta de "${u.nomeCompleto || u.email}"?\n\nIsso apagará o login e todos os dados no Firebase.`
        );
        if (!confirmou) return;

        try {
            const idToken = await user.getIdToken(true);
            const resp = await fetch(`https://auth.corenexa.com.br/admin/usuarios/${u.uid}`, {
                method: "DELETE",
                headers: { "Authorization": `Bearer ${idToken}` }
            });

            const data = await resp.json();

            if (resp.ok) {
                carregarUsuariosAdmin();
            } else {
                alert(data.error || "Erro ao excluir usuário.");
            }
        } catch (err) {
            alert("Erro de comunicação com o servidor.");
        }
    };
    
}
