import mongoose from 'mongoose'

const walletSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        require: true,
        unique: true,
    },
    walletAddress: {
        type: String,
        required: true,
        unique: true
    },
    privateKey: {
        type: String,
        required: true,
    },
    balance: {
        type: String,
        default: '0'
    },
    network: {
        type: String,
        default: 'ganache'
    },
    isActive: {
        type: Boolean,
        default: true
    }
},
    { timestamps: true });
    
const Wallet = mongoose.model('Wallet', walletSchema);
export default Wallet;